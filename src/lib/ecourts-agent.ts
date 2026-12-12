import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { dynamicTool, jsonSchema, type JSONSchema7, type ToolSet } from "ai";
import { extractCnrFromText, isCourtRelatedQuestion } from "./ecourts";

/**
 * Live eCourts data for the assistant, through the eCourtsIndia MCP server.
 * The ECOURTS_API_KEY is sent as a Bearer token from the server only; it
 * never reaches the browser.
 */
const MCP_URL = "https://mcp.ecourtsindia.com/mcp";
const CONNECT_TIMEOUT_MS = 6_000;
const TOOL_CALL_TIMEOUT_MS = 12_000;

/**
 * The only tools the assistant may call. Left out on purpose: electoral roll
 * and name searches (privacy), paid purchases (legal checks, FIR PDFs,
 * credits) and bulk tools.
 */
const TOOL_DESCRIPTIONS = {
  get_case_brief: "Key facts of a court case by its 16-character CNR: court, parties, status, next and last hearing.",
  check_cnr_causelist: "Whether case(s) are on an upcoming court cause list, by CNR.",
  get_case_with_latest_order: "A case by CNR plus a summary of its most recent court order. Use only when asked what the last order said.",
  lookup_offence: "Is a section cognizable, bailable, who tries it, punishment. E.g. section '318', act 'BNS'.",
  lookup_provision: "The text of one section or article, e.g. act 'BNS' number '318', or act 'Constitution' number '21'.",
  map_provision: "Translate a section between old and new criminal laws: IPC<->BNS, CrPC<->BNSS, Evidence Act<->BSA.",
  search_statute: "Full-text search of Indian Acts to find which section covers a topic.",
  lookup_fir: "Find one police FIR by state, police station, FIR number and year (free).",
} as const;

export const ALLOWED_ECOURTS_TOOLS = Object.keys(TOOL_DESCRIPTIONS) as Array<
  keyof typeof TOOL_DESCRIPTIONS
>;

/** Lookup results are cut to this many characters before the model reads them. */
const MAX_RESULT_CHARS = 3_500;

/** Most lookups one question may make before the model must answer. */
export const MAX_TOOL_CALLS = 3;

export const ECOURTS_TOOL_RULES = `You can look up live Indian court data with tools. Rules:
- Use a tool when the user gives a CNR, asks about a hearing, order or listing, or asks what a section says, whether it is bailable or cognizable, or its IPC/BNS equivalent. Do not use tools for general questions.
- A CNR the user gives is their consent to look that case up. Never search by a person's name.
- Never state a hearing date, order, party, status or what a section says unless a tool returned it. If a tool fails or finds nothing, say so plainly.
- A section with several sub-sections can be bailable in one and non-bailable in another: give the classification of the sub-section that fits, or say it depends and name the sub-sections.
- At most ${MAX_TOOL_CALLS} lookups, then answer. Keep the answer short and spoken-friendly: no tables, no raw codes.`;

const LEGAL_LOOKUP_HINT =
  /\b(section|sec\.?|s\.\s?\d|ipc|bns|bnss|crpc|bsa|fir|bail(able)?|cognizable|hearing|cause ?list|next date|order|article)\b|धारा|कलम|பிரிவு|ধারা/i;

/** Only questions that could need a lookup pay for the MCP connection. */
export function needsEcourtsTools(question: string): boolean {
  return (
    Boolean(extractCnrFromText(question)) ||
    isCourtRelatedQuestion(question) ||
    LEGAL_LOOKUP_HINT.test(question)
  );
}

export function isEcourtsAgentEnabled(): boolean {
  return (
    Boolean(process.env.ECOURTS_API_KEY?.trim()) &&
    process.env.ECOURTS_MCP_ENABLED?.trim().toLowerCase() !== "false"
  );
}

export interface EcourtsToolSession {
  tools: ToolSet;
  close: () => Promise<void>;
}

/**
 * Connects and returns the allowed tools, or null if the agent is off or the
 * server cannot be reached in time (the assistant then answers without tools).
 */
export async function openEcourtsTools(): Promise<EcourtsToolSession | null> {
  if (!isEcourtsAgentEnabled()) return null;
  let client: MCPClient | null = null;
  try {
    client = await withTimeout(
      createMCPClient({
        name: "kyr",
        transport: {
          type: "http",
          url: MCP_URL,
          headers: { Authorization: `Bearer ${process.env.ECOURTS_API_KEY!.trim()}` },
          redirect: "error",
        },
      }),
      CONNECT_TIMEOUT_MS
    );
    const { tools: offered } = await withTimeout(client.listTools(), CONNECT_TIMEOUT_MS);
    const opened = client;
    const tools: ToolSet = {};
    // Our own short descriptions: the server's are long enough to push a
    // request past Groq's free-tier size limit.
    for (const def of offered) {
      const name = def.name as keyof typeof TOOL_DESCRIPTIONS;
      if (!(name in TOOL_DESCRIPTIONS)) continue;
      tools[name] = dynamicTool({
        description: TOOL_DESCRIPTIONS[name],
        inputSchema: jsonSchema(compactSchema(def.inputSchema as JSONSchema7)),
        execute: async (args) => {
          const res = await opened.callTool({
            name,
            arguments: args as Record<string, unknown>,
            options: { timeout: TOOL_CALL_TIMEOUT_MS },
          });
          return resultText(res);
        },
      });
    }
    if (Object.keys(tools).length === 0) throw new Error("no allowed tools offered");
    return { tools, close: () => opened.close().catch(() => {}) };
  } catch (err) {
    console.warn(
      JSON.stringify({ ecourts_mcp: "unavailable", reason: (err as Error)?.message?.slice(0, 120) })
    );
    await client?.close().catch(() => {});
    return null;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

/** Drops raw-dump options and long parameter notes from a tool's input schema. */
export function compactSchema(schema: JSONSchema7): JSONSchema7 {
  const props: Record<string, JSONSchema7> = {};
  const entries = Object.entries(schema.properties ?? {}) as Array<[string, JSONSchema7 | boolean]>;
  for (const [key, raw] of entries) {
    if (key === "raw_full" || typeof raw === "boolean") continue;
    const { description, ...rest } = raw;
    props[key] = description ? { ...rest, description: description.slice(0, 100) } : rest;
  }
  return {
    type: "object",
    properties: props,
    ...(schema.required ? { required: schema.required.filter((k: string) => k in props) } : {}),
  };
}

/** The text of a tool result, cut to a size the model can afford to read. */
export function resultText(res: unknown): string {
  const r = res as { content?: Array<{ type: string; text?: string }>; isError?: boolean };
  const text = Array.isArray(r?.content)
    ? r.content.filter((c) => c.type === "text" && c.text).map((c) => c.text).join("\n")
    : JSON.stringify(res ?? "");
  const cut = text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n[truncated]` : text;
  return r?.isError ? `Lookup failed: ${cut}` : cut;
}
