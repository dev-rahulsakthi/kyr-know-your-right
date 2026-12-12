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

  const res = await callRaw(name, input, TOOL_CALL_TIMEOUT_MS);
  const text = resultText(res);
  if (cacheKey && !(res as { isError?: boolean })?.isError) writeCache(cacheKey, text);
  return text;
}

/** Longest a structured-data call may take (a district-wide case search can take ~25 s). */
export const MAX_DATA_CALL_TIMEOUT_MS = 35_000;

/**
 * Calls one allowed tool for code, not the model: returns the structured data
 * the server sends in <raw_json> (uncut), or null when there is none. Throws
 * when the server reports an error. With `cache`, the answer is kept for a
 * day even for tools the model's calls don't cache.
 */
export async function callEcourtsToolData(
  name: string,
  args: Record<string, unknown>,
  opts: { timeoutMs?: number; cache?: boolean } = {}
): Promise<unknown> {
  if (!toolSpec(name)) throw new Error(`Tool not allowed: ${name}`);
  const cacheKey = opts.cache ? `data:${name}:${stableJson(args)}` : null;
  const cached = cacheKey ? readCache(cacheKey) : undefined;
  if (cached !== undefined) return JSON.parse(cached);

  const timeout = Math.min(opts.timeoutMs ?? TOOL_CALL_TIMEOUT_MS, MAX_DATA_CALL_TIMEOUT_MS);
  const res = (await callRaw(name, { ...args }, timeout)) as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  if (res?.isError) throw new Error(`Lookup failed: ${name}`);
  const text = (res?.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : "")).join("\n");
  const data = parseRawJsonBlock(text);
  if (cacheKey && data !== null) writeCache(cacheKey, JSON.stringify(data));
  return data;
}

function parseRawJsonBlock(text: string): unknown {
  const m = text.match(/<raw_json>\s*([\s\S]*?)\s*(?:<\/raw_json>|$)/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** One tool call; a dropped session is reconnected once. */
async function callRaw(name: string, input: Record<string, unknown>, timeout: number): Promise<unknown> {
  const call = async () => (await getClient()).callTool({ name, arguments: input, options: { timeout } });
  try {
    return await call();
  } catch (err) {
    if (!isConnectionError(err)) throw err;
    resetClient();
    return await call();
  }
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
