import { CaseHearingEntry, CaseProvision, CaseRecord } from "./types";

const ECOURTS_BASE_URL = "https://webapi.ecourtsindia.com";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CNR_REGEX = /^[A-Z]{4}[0-9]{12}$/;

// In-memory 10-minute cache for CNR lookups (never written to disk or logged)
const caseCache = new Map<string, { data: CaseRecord; expiresAt: number }>();

export function normalizeCnr(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidCnr(cnr: string): boolean {
  return CNR_REGEX.test(cnr);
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

function extractLastOrder(
  judgmentOrders: unknown,
  interimOrders: unknown
): string {
  const combined: Array<{ orderDate: string; description: string }> = [];

  const collect = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const orderDate = String(obj.orderDate || obj.date || "").trim();
      const description = String(
        obj.description || obj.orderDetails || obj.orderType || obj.summary || "Order recorded"
      ).trim();
      if (orderDate || description) {
        combined.push({ orderDate, description });
      }
    }
  };

  collect(judgmentOrders);
  collect(interimOrders);

  if (combined.length === 0) {
    return "No order details available";
  }

  combined.sort((a, b) => {
    const ta = Date.parse(a.orderDate) || 0;
    const tb = Date.parse(b.orderDate) || 0;
    return tb - ta;
  });

  const latest = combined[0];
  return latest.orderDate
    ? `${latest.orderDate}: ${latest.description}`
    : latest.description;
}

function extractRecentHearings(history: unknown): CaseHearingEntry[] {
  if (!Array.isArray(history)) return [];
  const mapped: CaseHearingEntry[] = history
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((obj) => ({
      date: String(obj.hearingDate || obj.date || "").trim(),
      purpose: String(obj.purposeOfHearing || obj.purpose || obj.stage || "").trim(),
      business: String(obj.businessOnDate || obj.business || "").trim() || undefined,
    }));

  return mapped.slice(-5);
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

export async function fetchCaseByCnr(rawCnr: string): Promise<CaseRecord> {
  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    throw new EcourtsApiError("Case lookup is not configured.", 503);
  }

  const cnr = normalizeCnr(rawCnr);
  if (!isValidCnr(cnr)) {
    throw new EcourtsApiError(
      "Invalid CNR format. A CNR must be 16 characters: 4 letters followed by 12 digits (for example, MHPU010045212024).",
      400
    );
  }

  const cached = caseCache.get(cnr);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const response = await fetch(
    `${ECOURTS_BASE_URL}/api/partner/case/${encodeURIComponent(cnr)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw mapEcourtsError(response.status, text);
  }

  const json = (await response.json()) as {
    data?: {
      courtCaseData?: Record<string, unknown>;
      descriptions?: {
        enumLookup?: {
          caseType?: Record<string, string>;
        };
      };
    };
  };

  const ccd = json?.data?.courtCaseData;
  if (!ccd) {
    throw new EcourtsApiError(
      "Case not found for this CNR number.",
      404
    );
  }

  const caseTypeKey = ccd.caseType !== undefined && ccd.caseType !== null ? String(ccd.caseType) : "";
  const caseTypeLookup = json?.data?.descriptions?.enumLookup?.caseType;
  const case_type =
    (caseTypeKey && caseTypeLookup?.[caseTypeKey]) ||
    String(ccd.caseTypeRaw || caseTypeKey || "Not specified");

  const status = String(ccd.caseStatus || "Unknown").trim();
  const is_disposed = status.toUpperCase() === "DISPOSED";
  const decisionDate = String(ccd.decisionDate || "").trim();
  const next_hearing = is_disposed
    ? decisionDate
      ? `Disposed on ${decisionDate} (no upcoming hearing)`
      : "Disposed (no upcoming hearing)"
    : String(ccd.nextHearingDate || "Not scheduled").trim();

  const provisions = extractProvisions(ccd.provisions);

  const normalized: CaseRecord = {
    cnr,
    court: String(ccd.courtName || "Not specified").trim(),
    case_type,
    status,
    stage: String(ccd.purpose || "Not specified").trim(),
    next_hearing,
    is_disposed,
    last_hearing: String(ccd.lastHearingDate || "Not available").trim(),
    petitioners: toStringArray(ccd.petitioners),
    respondents: toStringArray(ccd.respondents),
    acts_and_sections: formatActsAndSections(ccd.actsAndSections, provisions),
    provisions,
    last_order: extractLastOrder(ccd.judgmentOrders, ccd.interimOrders),
    recent_hearings: extractRecentHearings(ccd.historyOfCaseHearings),
  };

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
  const json = (await res.json()) as {
    data?: Record<string, unknown>;
    heading?: string;
    title?: string;
    text?: string;
    content?: string;
    body?: string;
  };

  const payload: Record<string, unknown> = json.data || json;
  const heading = String(payload.heading || payload.title || "").trim();
  const text = String(payload.text || payload.content || payload.body || "").trim();
  const actName = String(payload.actName || payload.actTitle || payload.act || "").trim() || undefined;
  const sourceUrl = String(payload.url || payload.link || payload.sourceUrl || "").trim() || undefined;
  if (!text && !heading) return null;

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
  limit = 3
): Promise<Array<{ actKey: string; sectionNumber: string }>> {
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

  const json = (await res.json()) as {
    data?: Array<Record<string, unknown>>;
    hits?: Array<Record<string, unknown>>;
    results?: Array<Record<string, unknown>>;
  };

  const items = json.data || json.hits || json.results || [];
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => ({
      actKey: String(item.actKey || item.act_key || item.key || "").trim(),
      sectionNumber: String(
        item.sectionNumber || item.section_number || item.section || item.number || ""
      ).trim(),
    }))
    .filter((x) => x.actKey && x.sectionNumber)
    .slice(0, limit);
}

const TOPIC_SEARCH_HINTS: Record<string, string> = {
  consumer: "Consumer Protection Act defective goods refund",
  labour: "Payment of Wages Act unpaid wages labour",
  women_family: "Protection of Women from Domestic Violence Act harassment",
  police_fir: "BNSS Section 173 FIR police complaint",
  property: "property land civil suit possession",
  general: "",
};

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
      const hint = topic && TOPIC_SEARCH_HINTS[topic] ? TOPIC_SEARCH_HINTS[topic] : "";
      const biasedQuery = hint ? `${hint} ${question}` : question;
      targets = await searchSections(biasedQuery, apiKey, 3);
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
