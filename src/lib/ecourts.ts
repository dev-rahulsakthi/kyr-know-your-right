import {
  CaseFirDetails,
  CaseHearingEntry,
  CaseOrderEntry,
  CaseOtherSections,
  CaseProvision,
  CaseProvisionDetail,
  CaseRecord,
} from "./types";
import { normalizeRawCaseType } from "./records-format";
import {
  SEARCH_FETCH_LIMIT,
  parseSectionPayload,
  parseSectionSearchResponse,
  questionKeywords,
  rankSectionHits,
  type SectionSearchHit,
} from "./law-search";

const ECOURTS_BASE_URL = "https://webapi.ecourtsindia.com";
const MAX_SECTION_TEXT_CHARS = 2500;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const REFRESH_IDEMPOTENCY_MS = 15 * 1000; // 15 seconds
const CNR_REGEX = /^[A-Z]{4}[A-Z0-9]{2}[0-9]{10}$/;
const INLINE_CNR_REGEX = /\b([A-Za-z]{4}[A-Za-z0-9]{2}[0-9]{10})\b/;

// In-memory 10-minute cache for CNR lookups (never written to disk or logged)
const caseCache = new Map<string, { data: CaseRecord; expiresAt: number }>();
const provisionsCache = new Map<
  string,
  { data: CaseProvisionDetail[]; expiresAt: number }
>();
const lastRefreshByCnr = new Map<string, number>();

export function normalizeCnr(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidCnr(cnr: string): boolean {
  return CNR_REGEX.test(cnr);
}

export function extractCnrFromText(text: string): string | null {
  const match = text.match(INLINE_CNR_REGEX);
  return match ? normalizeCnr(match[1]) : null;
}

export class EcourtsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const name = obj.name || obj.partyName || obj.title || "";
        return typeof name === "string" ? name.trim() : "";
      }
      return "";
    })
    .filter(Boolean);
}

function formatActsAndSections(
  actsAndSections: unknown,
  provisions: CaseProvision[]
): string {
  if (typeof actsAndSections === "string" && actsAndSections.trim()) {
    return actsAndSections.trim();
  }
  if (Array.isArray(actsAndSections) && actsAndSections.length > 0) {
    const parts = actsAndSections
      .map((a) => {
        if (typeof a === "string") return a.trim();
        if (a && typeof a === "object") {
          const obj = a as Record<string, unknown>;
          const act = String(obj.act || obj.actName || "").trim();
          const sec = String(obj.section || obj.sections || "").trim();
          return [act, sec ? `Section ${sec}` : ""].filter(Boolean).join(" - ");
        }
        return "";
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join("; ");
  }
  if (provisions.length > 0) {
    return provisions
      .map((p) => `${p.actName || p.actKey} Section ${p.sectionNumber}`)
      .join("; ");
  }
  return "Not specified";
}

function extractProvisions(rawProvisions: unknown): CaseProvision[] {
  if (!Array.isArray(rawProvisions)) return [];
  const results: CaseProvision[] = [];
  for (const item of rawProvisions) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const actKey = String(obj.actKey || obj.act_key || obj.key || "").trim();
    const sectionNumber = String(
      obj.sectionNumber || obj.section_number || obj.section || obj.number || ""
    ).trim();
    const actName = String(obj.actName || obj.act || "").trim() || undefined;
    if (actKey && sectionNumber) {
      results.push({ actKey, sectionNumber, actName });
    }
  }
  return results;
}

function extractAllOrders(
  judgmentOrders: unknown,
  interimOrders: unknown
): CaseOrderEntry[] {
  const combined: CaseOrderEntry[] = [];

  const collect = (arr: unknown, kind: "Interim" | "Judgment") => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const date = String(obj.orderDate || obj.date || "").trim();
      const description = String(
        obj.description ||
          obj.orderDetails ||
          obj.orderType ||
          obj.summary ||
          "Order recorded"
      ).trim();
      if (date || description) {
        combined.push({ date, description, kind });
      }
    }
  };

  collect(judgmentOrders, "Judgment");
  collect(interimOrders, "Interim");

  combined.sort((a, b) => {
    const ta = Date.parse(a.date) || 0;
    const tb = Date.parse(b.date) || 0;
    return tb - ta;
  });

  return combined;
}

function summarizeArrayItems(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const parts = Object.entries(obj)
          .filter(
            ([k, v]) =>
              v !== null &&
              v !== undefined &&
              String(v).trim() !== "" &&
              !/url|pdf|link/i.test(k)
          )
          .map(([k, v]) => `${k}: ${String(v).trim()}`);
        return parts.join(" · ");
      }
      return "";
    })
    .filter(Boolean);
}

function extractFirDetails(raw: unknown): CaseFirDetails | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const policeStation = String(obj.policeStation || "").trim() || undefined;
  const firNumber =
    String(obj.firNumber || obj.caseNumber || "").trim() || undefined;
  const year = String(obj.year || "").trim() || undefined;
  if (!policeStation && !firNumber && !year) return null;
  return { policeStation, firNumber, year };
}

function extractLastOrder(
  judgmentOrders: unknown,
  interimOrders: unknown
): string {
  const combined = extractAllOrders(judgmentOrders, interimOrders);
  if (combined.length === 0) {
    return "No order details available";
  }
  const latest = combined[0];
  return latest.date
    ? `${latest.date}: ${latest.description}`
    : latest.description;
}

function extractRecentHearings(history: unknown): CaseHearingEntry[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((obj) => ({
      date: String(obj.hearingDate || obj.date || "").trim(),
      purpose: String(
        obj.purposeOfListing ||
          obj.purposeOfHearing ||
          obj.purpose ||
          obj.stage ||
          ""
      ).trim(),
      business:
        String(obj.businessOnDate || obj.business || "").trim() || undefined,
    }));
}

function mapEcourtsError(status: number, bodyText: string): EcourtsApiError {
  const lower = bodyText.toLowerCase();
  if (status === 400) {
    return new EcourtsApiError(
      "Invalid CNR format. Please check the 16-character CNR number.",
      400
    );
  }
  if (status === 402 || lower.includes("insufficient credit") || lower.includes("credits")) {
    return new EcourtsApiError(
      "Case lookup is temporarily unavailable due to insufficient API credits.",
      402
    );
  }
  if (status === 401 || status === 403) {
    return new EcourtsApiError(
      "Case lookup failed: the eCourtsIndia API key is invalid or unauthorized.",
      status
    );
  }
  if (status === 404) {
    return new EcourtsApiError(
      "Case not found for this CNR number. Please verify the 16-character CNR.",
      404
    );
  }
  if (status === 429) {
    return new EcourtsApiError(
      "Too many case lookup requests. Please wait a moment and try again.",
      429
    );
  }
  return new EcourtsApiError(
    "The eCourtsIndia service is temporarily unavailable. Please try again shortly.",
    status >= 500 ? status : 502
  );
}

export function normalizeCaseDetailResponse(
  rawCnr: string,
  json: unknown
): CaseRecord {
  const cnr = normalizeCnr(rawCnr);
  const root = (json && typeof json === "object" ? json : {}) as {
    data?: {
      courtCaseData?: Record<string, unknown>;
      entityInfo?: Record<string, unknown>;
      descriptions?: {
        enumLookup?: {
          caseType?: Record<string, string>;
          caseCategory?: Record<string, string>;
          courtCode?: Record<string, string>;
        };
      };
    };
  };

  const ccd = root?.data?.courtCaseData;
  if (!ccd) {
    throw new EcourtsApiError("Case not found for this CNR number.", 404);
  }

  const enumLookup = root?.data?.descriptions?.enumLookup;
  const caseTypeKey =
    ccd.caseType !== undefined && ccd.caseType !== null
      ? String(ccd.caseType)
      : "";
  const rawTypeText = String(
    ccd.caseTypeRaw || ccd.caseTypeName || caseTypeKey || ""
  ).trim();
  const mappedCaseType =
    caseTypeKey && enumLookup?.caseType?.[caseTypeKey]
      ? enumLookup.caseType[caseTypeKey].trim()
      : "";
  const validMapped =
    mappedCaseType && !/^unrecognized/i.test(mappedCaseType)
      ? mappedCaseType
      : "";
  const case_type = validMapped || (rawTypeText ? normalizeRawCaseType(rawTypeText) : "Not specified");
  const case_type_raw = !validMapped && rawTypeText ? rawTypeText : undefined;

  const catKey =
    ccd.caseCategory !== undefined && ccd.caseCategory !== null
      ? String(ccd.caseCategory)
      : "";
  const category =
    (catKey && enumLookup?.caseCategory?.[catKey]) || catKey || undefined;

  const status = String(ccd.caseStatus || "Unknown").trim();
  const is_disposed = status.toUpperCase() === "DISPOSED";
  const decisionDate = String(ccd.decisionDate || "").trim();
  const rawNextHearing = String(ccd.nextHearingDate || "").trim();
  const next_hearing = is_disposed
    ? decisionDate
      ? `Disposed on ${decisionDate} (no upcoming hearing)`
      : "Disposed (no upcoming hearing)"
    : rawNextHearing || "Not scheduled";

  const provisions = extractProvisions(ccd.provisions);
  const orders = extractAllOrders(ccd.judgmentOrders, ccd.interimOrders);
  const other_sections: CaseOtherSections = {
    interlocutoryApplications: summarizeArrayItems(ccd.interlocutoryApplications),
    notices: summarizeArrayItems(ccd.notices),
    processes: summarizeArrayItems(ccd.processes),
    taggedMatters: summarizeArrayItems(ccd.taggedMatters),
    linkCases: summarizeArrayItems(ccd.linkCases),
    earlierCourtDetails: summarizeArrayItems(ccd.earlierCourtDetails),
    filedDocuments: summarizeArrayItems(ccd.filedDocuments),
    caveatDetails: summarizeArrayItems(ccd.caveatDetails),
  };

  return {
    cnr,
    court: String(ccd.courtName || "Not specified").trim(),
    case_type,
    case_type_raw,
    category,
    status,
    stage: String(ccd.purpose || "Not specified").trim(),
    next_hearing,
    is_disposed,
    last_hearing: String(ccd.lastHearingDate || "Not available").trim(),
    filing_number: String(ccd.filingNumber || "").trim() || undefined,
    filing_date: String(ccd.filingDate || "").trim() || undefined,
    registration_number:
      String(ccd.registrationNumber || "").trim() || undefined,
    registration_date: String(ccd.registrationDate || "").trim() || undefined,
    first_hearing_date: String(ccd.firstHearingDate || "").trim() || undefined,
    raw_next_hearing_date: rawNextHearing || undefined,
    raw_decision_date: decisionDate || undefined,
    petitioners: toStringArray(ccd.petitioners),
    respondents: toStringArray(ccd.respondents),
    petitioner_advocates: toStringArray(ccd.petitionerAdvocates),
    respondent_advocates: toStringArray(ccd.respondentAdvocates),
    judges: toStringArray(ccd.judges),
    fir_details: extractFirDetails(ccd.firDetails),
    acts_and_sections: formatActsAndSections(ccd.actsAndSections, provisions),
    provisions,
    last_order: extractLastOrder(ccd.judgmentOrders, ccd.interimOrders),
    orders,
    recent_hearings: extractRecentHearings(ccd.historyOfCaseHearings),
    other_sections,
    date_modified:
      String(root?.data?.entityInfo?.dateModified || "").trim() || undefined,
  };
}

export async function fetchCaseProvisions(
  rawCnr: string,
  maxSections = 3,
  fetcher: typeof fetch = fetch
): Promise<CaseProvisionDetail[]> {
  const cnr = normalizeCnr(rawCnr);
  if (!isValidCnr(cnr)) return [];

  const cached = provisionsCache.get(cnr);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data.slice(0, maxSections);
  }

  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const res = await fetcher(
      `${ECOURTS_BASE_URL}/api/partner/case/${encodeURIComponent(cnr)}/provisions`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        provisions?: Array<{
          act_as_written?: string;
          number?: string;
          section?: {
            act?: { title?: string };
            text?: string;
            summary?: string;
            offence?: {
              cognizable?: string;
              bailable?: string;
              punishment?: string;
            };
          };
        }>;
      };
    };
    const items = Array.isArray(json?.data?.provisions)
      ? json.data.provisions
      : [];
    const mapped: CaseProvisionDetail[] = items
      .slice(0, maxSections)
      .map((p) => {
        const sec = p.section;
        const off = sec?.offence;
        const offParts = [
          off?.cognizable,
          off?.bailable,
          off?.punishment,
        ].filter(Boolean);
        return {
          act:
            String(sec?.act?.title || p.act_as_written || "").trim() || "Act",
          number: String(p.number || "").trim(),
          text: String(sec?.text || sec?.summary || "").trim(),
          note: offParts.join(" · "),
        };
      })
      .filter((x) => x.act || x.number || x.text);

    provisionsCache.set(cnr, {
      data: mapped,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return mapped;
  } catch {
    return [];
  }
}

export async function refreshCaseByCnr(
  rawCnr: string,
  fetcher: typeof fetch = fetch
): Promise<{ status: string; message: string; estimatedTime: string }> {
  const cnr = normalizeCnr(rawCnr);
  if (!isValidCnr(cnr)) {
    throw new EcourtsApiError(
      "The CNR must be 16 characters: 4 letters followed by 12 digits.",
      400
    );
  }

  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    throw new EcourtsApiError(
      "Case lookup is not configured.",
      503
    );
  }

  const last = lastRefreshByCnr.get(cnr) || 0;
  if (Date.now() - last < REFRESH_IDEMPOTENCY_MS) {
    return {
      status: "QUEUED",
      message: "Refresh already requested in the last 15 seconds.",
      estimatedTime: "5-10 seconds",
    };
  }

  const res = await fetcher(
    `${ECOURTS_BASE_URL}/api/partner/case/${encodeURIComponent(cnr)}/refresh`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw mapEcourtsError(res.status, text);
  }

  lastRefreshByCnr.set(cnr, Date.now());
  caseCache.delete(cnr);

  const json = (await res.json()) as {
    data?: { status?: string; message?: string; estimatedTime?: string };
  };
  return {
    status: String(json?.data?.status || "QUEUED"),
    message: String(json?.data?.message || "Case refresh request queued"),
    estimatedTime: String(json?.data?.estimatedTime || "5-10 seconds"),
  };
}

export async function fetchCaseByCnr(
  rawCnr: string,
  opts?: { bypassCache?: boolean; includeProvisions?: boolean }
): Promise<CaseRecord> {
  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    throw new EcourtsApiError("Case lookup is not configured.", 503);
  }

  const cnr = normalizeCnr(rawCnr);
  if (!isValidCnr(cnr)) {
    throw new EcourtsApiError(
      "Invalid CNR format. A CNR must be 16 alphanumeric characters (for example, MHPU010045212024 or HRKRB10009492026).",
      400
    );
  }

  if (!opts?.bypassCache) {
    const cached = caseCache.get(cnr);
    if (cached && cached.expiresAt > Date.now()) {
      if (opts?.includeProvisions && !cached.data.provision_details) {
        cached.data.provision_details = await fetchCaseProvisions(cnr, 3);
      }
      return cached.data;
    }
  }

  const response = await fetch(
    `${ECOURTS_BASE_URL}/api/partner/case/${encodeURIComponent(cnr)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    }
  );

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw mapEcourtsError(response.status, text);
  }

  const json = await response.json();
  const normalized = normalizeCaseDetailResponse(cnr, json);

  if (opts?.includeProvisions) {
    normalized.provision_details = await fetchCaseProvisions(cnr, 3);
  }

  caseCache.set(cnr, {
    data: normalized,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return normalized;
}

export interface SectionResult {
  actKey: string;
  actName?: string;
  sectionNumber: string;
  heading: string;
  text: string;
  url?: string;
}

async function fetchSingleSection(
  actKey: string,
  sectionNumber: string,
  apiKey: string
): Promise<SectionResult | null> {
  // Keys can contain slashes (e.g. "2023/45"), so do not URL-encode the slash in actKey
  const cleanKey = actKey.trim().replace(/^\/+|\/+$/g, "");
  const cleanNumber = encodeURIComponent(sectionNumber.trim());
  const url = `${ECOURTS_BASE_URL}/api/partner/acts/${cleanKey}/sections/${cleanNumber}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) return null;
  const { heading, text: fullText, actName, sourceUrl } = parseSectionPayload(
    await res.json()
  );
  if (!fullText && !heading) return null;
  // Long sections (e.g. definitions) would crowd the AI prompt.
  const text =
    fullText.length > MAX_SECTION_TEXT_CHARS
      ? `${fullText.slice(0, MAX_SECTION_TEXT_CHARS).trimEnd()} …`
      : fullText;

  return {
    actKey: cleanKey,
    actName,
    sectionNumber: sectionNumber.trim(),
    heading,
    text,
    url: sourceUrl,
  };
}

async function searchSections(
  query: string,
  apiKey: string,
  limit = SEARCH_FETCH_LIMIT
): Promise<SectionSearchHit[]> {
  const q = query.trim().slice(0, 200);
  if (!q) return [];

  const url = `${ECOURTS_BASE_URL}/api/partner/acts/search?q=${encodeURIComponent(q)}&limit=${limit}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) return [];
  return parseSectionSearchResponse(await res.json());
}

/**
 * Search phrases worded like statute section headings: the eCourtsIndia Law
 * search is keyword based, and these return the right central sections
 * (e.g. police_fir → BNSS s.173 "Information in cognizable cases").
 */
const TOPIC_SEARCH_HINTS: Record<string, string> = {
  consumer: "consumer complaint defective goods deficiency service",
  labour: "payment of wages delay deductions",
  women_family: "domestic violence protection order aggrieved person",
  police_fir: "information in cognizable cases police officer",
  // Tenancy and land are mostly state law; the local summary is more accurate.
  property: "",
  records: "summons warrant",
  general: "",
};

/** Topics where central Acts rarely answer the question (rent, land: state laws). */
const STATE_LAW_TOPICS = new Set(["property"]);

/**
 * Fetches up to 3 relevant statutory sections from the eCourtsIndia Law API.
 * Returns null if ECOURTS_API_KEY is missing or if the Law API fails.
 */
export async function fetchLawSectionsForQuestion(
  question: string,
  caseContext?: CaseRecord | null,
  topic?: string
): Promise<SectionResult[] | null> {
  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    let targets: Array<{ actKey: string; sectionNumber: string }> = [];

    if (caseContext && caseContext.provisions.length > 0) {
      // Cap at 3 sections per question to control credit cost
      targets = caseContext.provisions.slice(0, 3).map((p) => ({
        actKey: p.actKey,
        sectionNumber: p.sectionNumber,
      }));
    } else {
      if (topic && STATE_LAW_TOPICS.has(topic)) return null;
      const hint = topic && TOPIC_SEARCH_HINTS[topic] ? TOPIC_SEARCH_HINTS[topic] : "";
      const keywords = questionKeywords(question);
      // Topic phrase first (reliable); the question's own keywords only when the
      // topic phrase is missing or thin. At most 2 search calls per question.
      const hintHits = hint ? await searchSections(hint, apiKey) : [];
      const questionHits =
        hintHits.length < 3 && keywords.length > 0
          ? await searchSections(keywords.join(" "), apiKey)
          : [];
      targets = rankSectionHits(hintHits, questionHits, keywords, 3);
    }

    if (targets.length === 0) return null;

    const fetched = await Promise.all(
      targets.slice(0, 3).map((t) => fetchSingleSection(t.actKey, t.sectionNumber, apiKey))
    );

    const valid = fetched.filter((x): x is SectionResult => x !== null);
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export interface CourtSearchMatch {
  cnr?: string;
  caseNumber?: string;
  court?: string;
  title?: string;
  status?: string;
  nextHearing?: string;
  purpose?: string;
  judge?: string;
  filingDate?: string;
}

export interface CourtSearchResponse {
  totalHits: number | null;
  facetMode: string | null;
  appliedFilters: {
    q?: string;
    district?: string;
    filingDateStart?: string;
    filingDateEnd?: string;
  };
  matches: CourtSearchMatch[];
  isCauseList: boolean;
}

const COURT_QUERY_REGEX =
  /\b(court|case|cases|hearing|judge|advocate|order|judgment|judgement|petition|bench|cause\s*list|causelist|tribunal|high\s*court|supreme\s*court|district\s*court|taluka|cnr|suit|appeal|writ|bail|theft|fir)\b|कोर्ट|अदालत|मुकदमा|सुनवाई|तारीख|न्यायालय|खटला|வழக்கு|நீதிமன்றம்|আদালত|মামলা/i;

const NON_DISTRICT_WORDS = new Set([
  "india",
  "court",
  "courts",
  "police",
  "station",
  "this",
  "last",
  "next",
  "the",
  "a",
  "an",
  "month",
  "year",
  "week",
  "day",
  "days",
  "case",
  "cases",
  "law",
  "detail",
  "details",
]);

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseCourtSearchFilters(question: string): {
  q: string;
  district?: string;
  filingDateStart?: string;
  filingDateEnd?: string;
  isCountQuery: boolean;
  isCauseList: boolean;
} {
  const now = new Date();
  const lower = question.toLowerCase();
  const isCountQuery = /\b(how\s+many|total|count|number\s+of)\b/i.test(question);
  const isCauseList = /\b(cause\s*list|causelist|board|today'?s\s+hearing)\b/i.test(
    question
  );

  let filingDateStart: string | undefined;
  let filingDateEnd: string | undefined;

  if (/\bthis\s+month\b/i.test(lower)) {
    filingDateStart = formatIsoDate(
      new Date(now.getFullYear(), now.getMonth(), 1)
    );
    filingDateEnd = formatIsoDate(now);
  } else if (/\blast\s+month\b/i.test(lower)) {
    const firstLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    filingDateStart = formatIsoDate(firstLastMonth);
    filingDateEnd = formatIsoDate(endLastMonth);
  } else if (/\btoday\b/i.test(lower)) {
    const today = formatIsoDate(now);
    filingDateStart = today;
    filingDateEnd = today;
  } else if (/\b(this\s+week|last\s+7\s+days)\b/i.test(lower)) {
    const start = new Date(now);
    start.setDate(now.getDate() - 7);
    filingDateStart = formatIsoDate(start);
    filingDateEnd = formatIsoDate(now);
  } else if (/\blast\s+30\s+days\b/i.test(lower)) {
    const start = new Date(now);
    start.setDate(now.getDate() - 30);
    filingDateStart = formatIsoDate(start);
    filingDateEnd = formatIsoDate(now);
  } else if (/\bthis\s+year\b/i.test(lower)) {
    filingDateStart = `${now.getFullYear()}-01-01`;
    filingDateEnd = formatIsoDate(now);
  } else {
    const yearMatch = lower.match(/\b(?:in|year)\s+(20[0-2][0-9])\b/);
    if (yearMatch) {
      const yr = Number(yearMatch[1]);
      filingDateStart = `${yr}-01-01`;
      filingDateEnd =
        yr === now.getFullYear() ? formatIsoDate(now) : `${yr}-12-31`;
    }
  }

  let district: string | undefined;
  const locMatch = question.match(
    /\b(?:in|at|from)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)\b(?=\s*(?:court|district|$|\?|,|\.|for|this|last|on))/i
  );
  if (locMatch) {
    const candidate = locMatch[1].trim();
    const firstWord = candidate.split(/\s+/)[0].toLowerCase();
    if (!NON_DISTRICT_WORDS.has(firstWord)) {
      district = candidate
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
    }
  }

  // Strip conversational boilerplate so `q` is a focused search keyword
  let cleaned = question
    .replace(/\b(how\s+many|total|count|number\s+of|show\s+me|find|get|list|check)\b/gi, " ")
    .replace(/\b(registered|filed|pending|disposed|cases|case|details|status)\b/gi, " ")
    .replace(/\b(this\s+month|last\s+month|this\s+year|this\s+week|last\s+7\s+days|last\s+30\s+days|today)\b/gi, " ");

  if (district) {
    cleaned = cleaned.replace(
      new RegExp(`\\b(?:in|at|from)\\s+${district}\\b`, "i"),
      " "
    );
  }

  cleaned = cleaned
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);

  return {
    q: cleaned || question.trim().slice(0, 150),
    district,
    filingDateStart,
    filingDateEnd,
    isCountQuery,
    isCauseList,
  };
}

export function isCourtRelatedQuestion(question: string): boolean {
  return COURT_QUERY_REGEX.test(question);
}

function normalizeSearchItems(items: Array<Record<string, unknown>>): CourtSearchMatch[] {
  return items.slice(0, 3).map((item) => {
    const ccd =
      item.courtCaseData && typeof item.courtCaseData === "object"
        ? (item.courtCaseData as Record<string, unknown>)
        : item;
    const petitioners = toStringArray(ccd.petitioners);
    const respondents = toStringArray(ccd.respondents);
    const partyTitle =
      petitioners.length || respondents.length
        ? `${petitioners[0] || "Petitioner"} vs ${respondents[0] || "Respondent"}`
        : undefined;

    return {
      cnr: String(ccd.cnr || item.cnr || "").trim() || undefined,
      caseNumber:
        String(
          ccd.caseNumber ||
            ccd.registrationNumber ||
            ccd.filingNumber ||
            item.caseNumber ||
            ""
        ).trim() || undefined,
      court:
        String(
          ccd.courtName || ccd.court || ccd.district || item.courtName || item.court || ""
        ).trim() || undefined,
      title:
        String(ccd.caseTitle || item.title || partyTitle || "").trim() ||
        undefined,
      status:
        String(ccd.caseStatus || ccd.status || item.status || "").trim() ||
        undefined,
      nextHearing:
        String(
          ccd.nextHearingDate || ccd.hearingDate || item.date || ""
        ).trim() || undefined,
      purpose:
        String(
          ccd.purpose || ccd.purposeOfHearing || item.purpose || ""
        ).trim() || undefined,
      judge: String(ccd.judge || ccd.judgeName || item.judge || "").trim() || undefined,
      filingDate:
        String(ccd.filingDate || item.filingDate || "").trim() || undefined,
    };
  });
}

/**
 * Searches eCourtsIndia Case Search v2 or Cause List Search when the user asks
 * court-related questions, extracting district, filing date range, and totalHits.
 * Returns null if ECOURTS_API_KEY is missing or if the request fails.
 */
export async function fetchCourtSearchForQuestion(
  question: string
): Promise<CourtSearchResponse | null> {
  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey || !isCourtRelatedQuestion(question)) return null;

  const trimmed = question.trim();
  if (!trimmed) return null;

  const filters = parseCourtSearchFilters(trimmed);
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);

  let endpoint: string;
  if (filters.isCauseList) {
    params.set("limit", "3");
    if (filters.district) params.set("district", filters.district);
    endpoint = `${ECOURTS_BASE_URL}/api/partner/causelist/search?${params.toString()}`;
  } else {
    params.set("pageSize", "3");
    if (filters.district) params.set("district", filters.district);
    if (filters.filingDateStart) {
      params.set("filingDateStart", filters.filingDateStart);
    }
    if (filters.filingDateEnd) {
      params.set("filingDateEnd", filters.filingDateEnd);
    }
    if (filters.isCountQuery || filters.filingDateStart) {
      params.set("sortBy", "filingDate");
      params.set("sortOrder", "desc");
    }
    endpoint = `${ECOURTS_BASE_URL}/api/partner/v2/search?${params.toString()}`;
  }

  try {
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      data?:
        | Array<Record<string, unknown>>
        | {
            results?: Array<Record<string, unknown>>;
            hits?: Array<Record<string, unknown>>;
            totalHits?: number;
            facetMode?: string;
          };
      results?: Array<Record<string, unknown>>;
      hits?: Array<Record<string, unknown>>;
      totalHits?: number;
    };

    const dataObj =
      json.data && !Array.isArray(json.data) ? json.data : undefined;
    const items = Array.isArray(json.data)
      ? json.data
      : dataObj?.results || dataObj?.hits || json.results || json.hits || [];

    const totalHits =
      typeof dataObj?.totalHits === "number"
        ? dataObj.totalHits
        : typeof json.totalHits === "number"
        ? json.totalHits
        : null;
    const facetMode =
      typeof dataObj?.facetMode === "string" ? dataObj.facetMode : null;

    const matches = Array.isArray(items)
      ? normalizeSearchItems(items).filter(
          (m) => m.cnr || m.caseNumber || m.court || m.title || m.filingDate
        )
      : [];

    if (matches.length === 0 && totalHits === null) return null;

    return {
      totalHits,
      facetMode,
      appliedFilters: {
        q: filters.q,
        district: filters.district,
        filingDateStart: filters.filingDateStart,
        filingDateEnd: filters.filingDateEnd,
      },
      matches,
      isCauseList: filters.isCauseList,
    };
  } catch {
    return null;
  }
}
