import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { readCache, stableJson, writeCache } from "./cache";
import { toolSpec } from "./catalog";
import { resultText } from "./results";

/**
 * One shared connection to the eCourtsIndia MCP server for the whole server
 * process, reused across requests (a new connection costs about a second).
 * ECOURTS_API_KEY goes as a Bearer token from the server only; it never
 * reaches the browser.
 */
const MCP_URL = "https://mcp.ecourtsindia.com/mcp";
const CONNECT_TIMEOUT_MS = 6_000;
const TOOL_CALL_TIMEOUT_MS = 20_000;
/** Tools that poll the court servers may wait at most this long. */
const MAX_WAIT_SECONDS = 15;
/** The tool list is fetched again after this long. */
const TOOL_LIST_TTL_MS = 60 * 60 * 1000;

type ToolDefinitions = Awaited<ReturnType<MCPClient["listTools"]>>["tools"];

let clientPromise: Promise<MCPClient> | null = null;
let toolList: { tools: ToolDefinitions; at: number } | null = null;

export function isEcourtsMcpEnabled(): boolean {
  return (
    Boolean(process.env.ECOURTS_API_KEY?.trim()) &&
    process.env.ECOURTS_MCP_ENABLED?.trim().toLowerCase() !== "false"
  );
}

function getClient(): Promise<MCPClient> {
  if (!clientPromise) {
    clientPromise = withTimeout(
      createMCPClient({
        name: "kyr",
        transport: {
          type: "http",
          url: MCP_URL,
          headers: { Authorization: `Bearer ${process.env.ECOURTS_API_KEY!.trim()}` },
          redirect: "error",
          onSessionExpired: () => resetClient(),
        },
      }),
      CONNECT_TIMEOUT_MS
    ).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

function resetClient(): void {
  const old = clientPromise;
  clientPromise = null;
  toolList = null;
  old?.then((c) => c.close()).catch(() => {});
}

/** The server's tool definitions (cached for an hour). */
export async function listEcourtsTools(): Promise<ToolDefinitions> {
  if (toolList && Date.now() - toolList.at < TOOL_LIST_TTL_MS) return toolList.tools;
  const client = await getClient();
  const { tools } = await withTimeout(client.listTools(), CONNECT_TIMEOUT_MS);
  toolList = { tools, at: Date.now() };
  return tools;
}

/**
 * Calls one allowed tool and returns its answer as text the model can read.
 * Cacheable tools answer from the cache when they can. A dropped session is
 * reconnected once.
 */
export async function callEcourtsTool(name: string, args: Record<string, unknown>): Promise<string> {
  const spec = toolSpec(name);
  if (!spec) throw new Error(`Tool not allowed: ${name}`);
  const input = { ...args };
  if (typeof input.maxWaitSeconds === "number") {
    input.maxWaitSeconds = Math.min(input.maxWaitSeconds, MAX_WAIT_SECONDS);
  }
  const cacheKey = spec.cache ? `${name}:${stableJson(input)}` : null;
  const cached = cacheKey ? readCache(cacheKey) : undefined;
  if (cached !== undefined) return cached;

  const call = async () =>
    (await getClient()).callTool({ name, arguments: input, options: { timeout: TOOL_CALL_TIMEOUT_MS } });
  let res: unknown;
  try {
    res = await call();
  } catch (err) {
    if (!isConnectionError(err)) throw err;
    resetClient();
    res = await call();
  }
  const text = resultText(res);
  if (cacheKey && !(res as { isError?: boolean })?.isError) writeCache(cacheKey, text);
  return text;
}

function isConnectionError(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err).toLowerCase();
  return /session|closed|not connected|econnreset|socket|fetch failed|404/.test(msg);
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}
