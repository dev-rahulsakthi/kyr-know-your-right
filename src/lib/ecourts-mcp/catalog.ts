import { extractCnrFromText, isCourtRelatedQuestion } from "../ecourts";

/**
 * The eCourtsIndia MCP tools KYR may use, as data: the group each belongs
 * to, the short description the model sees, and whether answers may be
 * cached. A question gets only the groups it needs, which keeps every
 * request small enough for Groq's free tier.
 *
 * Never offered:
 * - electoral roll (search_electoral_roll, lookup_epic, get_electoral_capabilities):
 *   voter details of private people;
 * - paid purchases (submit_legal_check Rs 99, get_fir_pdf Rs 5, buy_credits);
 * - this account's own legal checks (get_legal_check, list_legal_checks).
 */
export type ToolGroup = "case" | "statute" | "fir" | "search" | "courts";

export const ALL_TOOL_GROUPS: readonly ToolGroup[] = ["case", "statute", "fir", "search", "courts"];

export interface ToolSpec {
  group: ToolGroup;
  description: string;
  /** For tools with dozens of filters: the only parameters the model sees. */
  params?: readonly string[];
  /** Statute text and the court directory change rarely: answers are kept a day. */
  cache?: boolean;
}

export const TOOLS: Record<string, ToolSpec> = {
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
  lookup_offence: { group: "statute", cache: true, description: "Is a section cognizable, bailable, who tries it, punishment. E.g. section '318', act 'BNS'." },
  lookup_provision: { group: "statute", cache: true, description: "Text of one section or article, e.g. act 'BNS' number '318', or act 'Constitution' number '21'." },
  lookup_provisions: { group: "statute", cache: true, description: "Text of up to 50 sections at once." },
  map_provision: { group: "statute", cache: true, description: "New section for an old one: act is the law the given section is FROM, e.g. act 'IPC' section '498A' gives BNS 85. Also CrPC->BNSS, Evidence Act->BSA." },
  search_statute: { group: "statute", cache: true, description: "Full-text search of Indian Acts to find which section covers a topic." },
  resolve_act: { group: "statute", cache: true, description: "Turn an Act's name into the key the other statute tools take." },
  get_cpc_rule: { group: "statute", cache: true, description: "Text of a Civil Procedure Code Order and Rule, e.g. Order 39 Rule 1." },
  // Police FIRs (finding one is free; buying the PDF is not offered)
  lookup_fir: { group: "fir", description: "Find one FIR by state, police station, FIR number and year. Free." },
  get_fir_locations: { group: "fir", cache: true, description: "Which states, districts and police stations have FIRs on record, with their codes." },
  // Finding cases
  search_cases: {
    group: "search",
    description: "Search court cases by topic, advocate, judge, court, type, status or year. Never by a private person's name.",
    params: ["query", "advocates", "judges", "courtCodes", "stateCodes", "districtCodes", "caseTypes", "caseStatuses", "filingYears", "nextHearingDateFrom", "nextHearingDateTo"],
  },
  search_and_get_first_case: {
    group: "search",
    description: "Search cases by topic, advocate, judge or court and get the top match's details. Never by a private person's name.",
    params: ["query", "advocates", "judges", "courtCodes", "caseTypes", "caseStatuses", "filingYears", "sortBy", "sortOrder"],
  },
  search_and_brief_top_cases: {
    group: "search",
    description: "Search cases by topic, advocate, judge or court and get key facts of the top few. Never by a private person's name.",
    params: ["query", "advocates", "judges", "courtCodes", "caseTypes", "caseStatuses", "filingYears", "sortBy", "sortOrder", "maxResults"],
  },
  find_filter_values: { group: "search", cache: true, description: "Turn a name (district, court, case type) into the exact code search_cases needs. Free." },
  lookup_enum: { group: "search", cache: true, description: "Valid codes for a search filter. Free." },
  fetch_live_enums: { group: "search", cache: true, description: "Current valid codes for search filters. Free.", params: ["types", "filter", "enum_type", "search"] },
  get_search_capabilities: { group: "search", cache: true, description: "What search_cases can filter and sort by." },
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
  get_states: { group: "courts", cache: true, description: "All states and union territories with their codes. Free." },
  get_districts: { group: "courts", cache: true, description: "Districts in a state. Free." },
  get_complexes: { group: "courts", cache: true, description: "Court complexes in a district. Free." },
  get_courts: { group: "courts", cache: true, description: "Courts in a complex, with room numbers and judges. Free." },
};

export const ALLOWED_ECOURTS_TOOLS = Object.keys(TOOLS);

export function toolSpec(name: string): ToolSpec | undefined {
  return Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
}

const STATUTE_HINT =
  /\b(section|sec\.?|s\.\s?\d|ipc|bns|bnss|crpc|bsa|cpc|act|article|bail(able)?|cognizable|punishment|offen[cs]e|new law|old law|sanhita|nyaya)\b|\b\d{2,3}[a-z]?\s+(now|under)\b|धारा|कलम|பிரிவு|ধারা/i;
const FIR_HINT = /\bfir\b|first information report|एफ\.?आई\.?आर|एफआईआर/i;
const CASE_HINT =
  /\b(my case|case status|hearing|next date|order|judg(e)?ment|listed|adjourn|disposed|refresh)\b|सुनवाई|तारीख/i;
const SEARCH_HINT =
  /\b(cases? (of|against|filed|by|about|on|under)|find (a |the |my )?case|search|judg(e)?ments? (on|about))\b|मुकदमे|केस/i;
const COURTS_HINT =
  /\b(court|judge|advocate|docket|cause ?list|listed today|district|high court|supreme court)\b|अदालत|न्यायालय|कोर्ट|நீதிமன்ற|கோர்ட்|আদালত|কোর্ট/i;

/** Which tool groups one message needs; none means answer without tools. */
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
  return ALL_TOOL_GROUPS.filter((g) => groups.has(g));
}

/**
 * Whether the message names something specific to look up (a section or
 * article number, a CNR, an FIR number). Then the first step must call a
 * tool, so the answer comes from the record and not from the model's memory.
 */
export function needsSpecificLookup(message: string): boolean {
  return (
    Boolean(extractCnrFromText(message)) ||
    /\bfir\b\D{0,20}\d+/i.test(message) ||
    /\b(section|sec\.?|s\.|article|art\.?|ipc|bns|bnss|crpc|order)\s*\d+/i.test(message) ||
    /\b\d{2,3}[a-z]?\b.{0,40}\b(bailable|ipc|bns|new law|punishment|jail)\b/i.test(message) ||
    /(धारा|कलम|பிரிவு|ধারা)\s*\d+/.test(message)
  );
}

/**
 * Tool groups for one turn of a conversation: this message plus the user's
 * last two turns, so a follow-up ("it's FIR 45 at Anna Nagar station",
 * "when is the next date?") keeps the tools the conversation was using.
 */
export function pickToolGroupsForConversation(
  message: string,
  history: ReadonlyArray<{ role: string; text: string }> = []
): ToolGroup[] {
  const recent = history.filter((t) => t.role === "user").slice(-2).map((t) => t.text);
  const groups = new Set<ToolGroup>();
  for (const text of [message, ...recent]) {
    for (const g of pickToolGroups(text)) groups.add(g);
  }
  return ALL_TOOL_GROUPS.filter((g) => groups.has(g));
}
