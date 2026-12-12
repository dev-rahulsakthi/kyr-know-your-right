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
const TOOL_CALL_TIMEOUT_MS = 20_000;
/** Tools that poll the court servers may wait at most this long. */
const MAX_WAIT_SECONDS = 15;

type ToolGroup = "case" | "statute" | "fir" | "search" | "courts";

interface ToolSpec {
  group: ToolGroup;
  description: string;
  /** For tools with dozens of filters: the only parameters the model sees. */
  params?: readonly string[];
}

/**
 * Every eCourtsIndia MCP tool the assistant may call, in groups; a question
 * gets only the groups it needs, which keeps each request under Groq's
 * free-tier size limit. Left out on purpose:
 * - electoral roll (search_electoral_roll, lookup_epic, get_electoral_capabilities):
 *   voter details of private people;
 * - paid purchases (submit_legal_check ₹99, get_fir_pdf ₹5, buy_credits);
 * - this account's own legal checks (get_legal_check, list_legal_checks).
 */
const TOOLS: Record<string, ToolSpec> = {
  // A known case, by CNR
  get_case_brief: { group: "case", description: "Default first call for a CNR: court, parties, status, next and last hearing." },
  get_case_details: { group: "case", description: "Full record of a case by CNR: parties, advocates, judges, hearing history, orders." },
  get_case_with_latest_order: { group: "case", description: "A case by CNR plus an AI summary of its latest order. Use when asked what the last order said." },
  list_case_orders: { group: "case", description: "List of all orders on a case by CNR (dates and filenames, no text)." },
  get_order_ai_analysis: { group: "case", description: "Summary and outcome of one order: CNR plus filename from list_case_orders." },
  get_order_markdown: { group: "case", description: "Full text of one order: CNR plus filename from list_case_orders.", params: ["cnr", "filename", "maxWaitSeconds"] },
  check_cnr_causelist: { group: "case", description: "Whether case(s) are on an upcoming cause list, by CNR." },
  lookup_case_provisions: { group: "case", description: "The sections of law a case is filed under, by CNR, with their text." },
  refresh_case: { group: "case", description: "Ask for fresh data from the court website for a CNR whose next hearing date has passed." },
  refresh_and_wait_for_case: { group: "case", description: "Refresh a CNR from the court website and wait briefly for the new data." },
  check_refresh_status: { group: "case", description: "Whether an earlier refresh of CNR(s) has finished." },
  batch_get_case_details: { group: "case", description: "Details of 2 to 20 cases at once, by CNR." },
  monitor_portfolio: { group: "case", description: "Current key facts for a list of CNRs: 'any updates on my cases?'." },
  bulk_refresh_cases: { group: "case", description: "Ask for fresh data for up to 50 CNRs." },
  // What the law says
  lookup_offence: { group: "statute", description: "Is a section cognizable, bailable, who tries it, punishment. E.g. section '318', act 'BNS'." },
  lookup_provision: { group: "statute", description: "Text of one section or article, e.g. act 'BNS' number '318', or act 'Constitution' number '21'." },
  lookup_provisions: { group: "statute", description: "Text of up to 50 sections at once." },
  map_provision: { group: "statute", description: "New section for an old one: act is the law the given section is FROM, e.g. act 'IPC' section '498A' gives BNS 85. Also CrPC->BNSS, Evidence Act->BSA." },
  search_statute: { group: "statute", description: "Full-text search of Indian Acts to find which section covers a topic." },
  resolve_act: { group: "statute", description: "Turn an Act's name into the key the other statute tools take." },
  get_cpc_rule: { group: "statute", description: "Text of a Civil Procedure Code Order and Rule, e.g. Order 39 Rule 1." },
  // Police FIRs (finding one is free; buying the PDF is not offered)
  lookup_fir: { group: "fir", description: "Find one FIR by state, police station, FIR number and year. Free." },
  get_fir_locations: { group: "fir", description: "Which states, districts and police stations have FIRs on record, with their codes." },
  // Finding cases
  search_cases: {
    group: "search",
    description: "Search court cases by topic, party, advocate, judge, court, type, status or year.",
    params: ["query", "petitioners", "respondents", "litigants", "advocates", "judges", "courtCodes", "stateCodes", "districtCodes", "caseTypes", "caseStatuses", "filingYears", "nextHearingDateFrom", "nextHearingDateTo"],
  },
  search_and_get_first_case: {
    group: "search",
    description: "Search cases and get the details of the top match in one call.",
    params: ["query", "petitioners", "respondents", "litigants", "advocates", "judges", "courtCodes", "caseTypes", "caseStatuses", "filingYears", "sortBy", "sortOrder"],
  },
  search_and_brief_top_cases: {
    group: "search",
    description: "Search cases and get key facts of the top few matches.",
    params: ["query", "litigants", "advocates", "judges", "courtCodes", "caseTypes", "caseStatuses", "filingYears", "sortBy", "sortOrder", "maxResults"],
  },
  find_filter_values: { group: "search", description: "Turn a name (district, court, case type) into the exact code search_cases needs. Free." },
  lookup_enum: { group: "search", description: "Valid codes for a search filter. Free." },
  fetch_live_enums: { group: "search", description: "Current valid codes for search filters. Free.", params: ["types", "filter", "enum_type", "search"] },
  get_search_capabilities: { group: "search", description: "What search_cases can filter and sort by." },
  // Hearing lists and the court directory
  search_causelist: {
    group: "courts",
    description: "Search daily cause lists (who is listed when) by date, court, judge, advocate, party or CNR.",
    params: ["q", "date", "startDate", "endDate", "judge", "advocate", "litigant", "court", "state", "stateCode", "districtCode", "courtComplexCode", "cnr", "limit"],
  },
  get_available_causelist_dates: { group: "courts", description: "Dates that have cause lists for a court. Free." },
  get_court_docket: {
    group: "courts",
    description: "A court complex's cause list for a day.",
    params: ["date", "state", "stateCode", "districtCode", "court", "courtComplexCode", "courtNo", "listType", "limit"],
  },
  get_states: { group: "courts", description: "All states and union territories with their codes. Free." },
  get_districts: { group: "courts", description: "Districts in a state. Free." },
  get_complexes: { group: "courts", description: "Court complexes in a district. Free." },
  get_courts: { group: "courts", description: "Courts in a complex, with room numbers and judges. Free." },
};

export const ALLOWED_ECOURTS_TOOLS = Object.keys(TOOLS);

/**
 * Statute text and the court directory change rarely, so their answers are
 * kept for a day: a repeat question costs no credits and no wait. Case data
 * (hearings, orders, cause lists) is never cached.
 */
const CACHEABLE_TOOLS = new Set([
  "lookup_offence", "lookup_provision", "lookup_provisions", "map_provision",
  "search_statute", "resolve_act", "get_cpc_rule",
  "get_states", "get_districts", "get_complexes", "get_courts", "get_fir_locations",
  "lookup_enum", "fetch_live_enums", "get_search_capabilities", "find_filter_values",
]);
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const resultCache = new Map<string, { text: string; at: number }>();

function readCache(key: string): string | undefined {
  const hit = resultCache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    resultCache.delete(key);
    return undefined;
  }
  return hit.text;
}

function writeCache(key: string, text: string): void {
  if (resultCache.size >= CACHE_MAX_ENTRIES) {
    // Maps keep insertion order: drop the oldest entry.
    const oldest = resultCache.keys().next().value;
    if (oldest !== undefined) resultCache.delete(oldest);
  }
  resultCache.set(key, { text, at: Date.now() });
}

/** Same arguments in any order give the same cache key; text is case-folded. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${k}:${stableJson((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return typeof value === "string" ? JSON.stringify(value.trim().toLowerCase()) : JSON.stringify(value);
}

export function clearEcourtsCache(): void {
  resultCache.clear();
}

/** Lookup results are cut to this many characters before the model reads them. */
const MAX_RESULT_CHARS = 2_500;

/** Most lookups one question may make before the model must answer. */
export const MAX_TOOL_CALLS = 3;

export const ECOURTS_TOOL_RULES = `You can look up live Indian court data with tools. Rules:
- Use a tool when the user gives a CNR, asks about a hearing, order, cause list, court or FIR, or asks what a section says, whether it is bailable or cognizable, or its IPC/BNS equivalent. Do not use tools for general questions.
- A CNR or FIR number the user gives is their consent to look that case up. Search by a person's name only for the user's own case, or a close family member's (parent, child, spouse, sibling) after the user says that relationship; never look up anyone else.
- Never state a hearing date, order, party, status or what a section says unless a tool returned it. If a tool fails or finds nothing, say so plainly.
- A section with several sub-sections can be bailable in one and non-bailable in another: give the classification of the sub-section that fits, or say it depends and name the sub-sections.
- An old section (IPC, CrPC, Evidence Act) asked about today: first map_provision with the old act and section to get the new BNS/BNSS/BSA section, then lookup_offence on that if bail or punishment is asked.
- Facts about courts (which courts, judges, cause lists) come from the court tools, not from memory.
- If LOADED CASE DETAILS are in the context, answer from them; use case tools only for what they lack (orders, cause list, fresher data).
- Search filters need exact codes: get them with find_filter_values (or get_states, get_districts) first. Zero results with a guessed code means nothing.
- At most ${MAX_TOOL_CALLS} lookups, then answer. Keep the answer short and spoken-friendly: no tables, no raw codes.`;

const STATUTE_HINT =
  /\b(section|sec\.?|s\.\s?\d|ipc|bns|bnss|crpc|bsa|cpc|act|article|bail(able)?|cognizable|punishment|offen[cs]e)\b|धारा|कलम|பிரிவு|ধারা/i;
const FIR_HINT = /\bfir\b|first information report|एफ\.?आई\.?आर|एफआईआर/i;
const CASE_HINT =
  /\b(my case|case status|hearing|next date|order|judg(e)?ment|listed|adjourn|disposed|refresh)\b|सुनवाई|तारीख/i;
const SEARCH_HINT =
  /\b(cases? (of|against|filed|by|about|on|under)|find (a |the |my )?case|search|judg(e)?ments? (on|about))\b|मुकदमे|केस/i;
const COURTS_HINT =
  /\b(court|judge|advocate|docket|cause ?list|listed today|district|high court|supreme court)\b|अदालत|न्यायालय/i;

/** Which tool groups a question needs; none means answer without tools. */
export function pickToolGroups(question: string): ToolGroup[] {
  const groups = new Set<ToolGroup>();
  if (extractCnrFromText(question) || CASE_HINT.test(question)) groups.add("case");
  if (STATUTE_HINT.test(question)) groups.add("statute");
  if (FIR_HINT.test(question)) groups.add("fir");
  if (SEARCH_HINT.test(question)) groups.add("search");
  if (COURTS_HINT.test(question)) groups.add("courts");
  if (groups.size === 0 && isCourtRelatedQuestion(question)) {
    groups.add("statute");
    groups.add("search");
  }
  return [...groups];
}

/** Only questions that could need a lookup pay for the MCP connection. */
export function needsEcourtsTools(question: string): boolean {
  return pickToolGroups(question).length > 0;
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
export async function openEcourtsTools(
  groups: readonly ToolGroup[] = ["case", "statute", "fir", "search", "courts"]
): Promise<EcourtsToolSession | null> {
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
      const name = def.name;
      const spec = Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
      if (!spec || !groups.includes(spec.group)) continue;
      tools[name] = dynamicTool({
        description: spec.description,
        inputSchema: jsonSchema(compactSchema(def.inputSchema as JSONSchema7, spec.params)),
        execute: async (args) => {
          const input = { ...(args as Record<string, unknown>) };
          if (typeof input.maxWaitSeconds === "number") {
            input.maxWaitSeconds = Math.min(input.maxWaitSeconds, MAX_WAIT_SECONDS);
          }
          const cacheKey = CACHEABLE_TOOLS.has(name) ? `${name}:${stableJson(input)}` : null;
          const cached = cacheKey ? readCache(cacheKey) : undefined;
          if (cached !== undefined) return cached;
          const res = await opened.callTool({
            name,
            arguments: input,
            options: { timeout: TOOL_CALL_TIMEOUT_MS },
          });
          const text = resultText(res);
          if (cacheKey && !(res as { isError?: boolean })?.isError) writeCache(cacheKey, text);
          return text;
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

/** Drops raw-dump options, unlisted filters and long parameter notes from a tool's input schema. */
const NEVER_PARAMS = new Set(["raw_full", "includePdf", "pdfBase64", "signed"]);

export function compactSchema(schema: JSONSchema7, keep?: readonly string[]): JSONSchema7 {
  const props: Record<string, JSONSchema7> = {};
  const entries = Object.entries(schema.properties ?? {}) as Array<[string, JSONSchema7 | boolean]>;
  // Long filter lists get shorter notes, so the whole tool stays small.
  const noteLength = keep ? 50 : 70;
  for (const [key, raw] of entries) {
    if (NEVER_PARAMS.has(key) || typeof raw === "boolean") continue;
    if (keep && !keep.includes(key)) continue;
    const { description, enum: choices, ...rest } = raw;
    // Long option lists are left to the server to check.
    const kept: JSONSchema7 = choices && choices.length <= 10 ? { ...rest, enum: choices } : rest;
    props[key] = description ? { ...kept, description: description.slice(0, noteLength) } : kept;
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
    ? r.content
        .filter((c) => c.type === "text" && c.text)
        .map((c) => c.text!.replace(/<raw_json>[\s\S]*?(<\/raw_json>|$)/g, "").trim())
        .filter(Boolean)
        .join("\n")
    : JSON.stringify(res ?? "");
  const cut = text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n[truncated]` : text;
  return r?.isError ? `Lookup failed: ${cut}` : cut;
}
