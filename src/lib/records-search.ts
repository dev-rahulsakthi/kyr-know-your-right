import crypto from "node:crypto";
import { normalizeRawCaseType } from "./records-format";

const ECOURTSINDIA_BASE = "https://webapi.ecourtsindia.com";
export const UPSTREAM_TIMEOUT_MS = 45_000;
export const TOTAL_BUDGET_MS = 120_000;
const FACETS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX = 5;
const DISTINCT_NAMES_WINDOW_MS = 30 * 60 * 1000; // 30 minutes
const DISTINCT_NAMES_MAX = 3;

export const MAX_RESULTS = 500;
export const API_PAGE_SIZE = 100;
export const BROAD_FIRST_PAGE_SIZE = 50;

export type RecordsRoleFilter = "any" | "petitioner" | "respondent";
export type RecordsStatusFilter = "any" | "pending" | "disposed";
export type RecordsMatchMode = "exact" | "fuzzy";

export type RecordsErrorType =
  | "CONFIG_MISSING"
  | "UPSTREAM_NETWORK"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_AUTH"
  | "UPSTREAM_CREDITS"
  | "UPSTREAM_RATE_LIMIT"
  | "UPSTREAM_BAD_REQUEST"
  | "UPSTREAM_SERVER"
  | "UPSTREAM_BAD_RESPONSE"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "DISTINCT_NAMES_LIMIT";

export interface FacetOptionItem {
  value: string;
  label: string;
  key?: string;
  parents?: Record<string, string>;
}

export interface FacetsCatalogData {
  states: FacetOptionItem[];
  districtsByState: Record<string, FacetOptionItem[]>;
}

export interface RecordMatchCard {
  cnr: string;
  caseNumber: string;
  petitioners: string[];
  respondents: string[];
  courtName: string;
  courtLevel: string;
  caseType: string;
  caseTypeRaw?: string;
  status: "Pending" | "Disposed" | "Unknown";
  filingDate: string;
  filingYear: string;
  nextHearingDate: string;
  decisionDate: string;
  actsAndSections: string;
  matchedAs: "petitioner" | "respondent" | null;
}

export interface RecordsSearchResponse {
  results: RecordMatchCard[];
  totalHits: number;
  apiTotalHits?: number;
  facetMode?: string;
  truncated: boolean;
  statusCounts: {
    pending: number;
    disposed: number;
  };
}

export class RecordsApiError extends Error {
  errorType: RecordsErrorType;
  status: number;
  upstreamCode: string;
  elapsedMs: number;
  partialResults?: RecordMatchCard[];

  constructor(opts: {
    errorType: RecordsErrorType;
    message: string;
    status: number;
    upstreamCode?: string;
    elapsedMs?: number;
    partialResults?: RecordMatchCard[];
  }) {
    super(opts.message);
    this.errorType = opts.errorType;
    this.status = opts.status;
    this.upstreamCode = opts.upstreamCode || opts.errorType;
    this.elapsedMs = opts.elapsedMs ?? 0;
    this.partialResults = opts.partialResults;
  }
}

let cachedFacets: {
  etag: string | null;
  expiresAt: number;
  data: FacetsCatalogData;
} | null = null;

const searchCache = new Map<
  string,
  { expiresAt: number; data: RecordsSearchResponse }
>();

const rateLimitBuckets = new Map<string, number[]>();
const distinctNameBuckets = new Map<
  string,
  Array<{ nameHash: string; ts: number }>
>();

export function hashIdentifier(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function clearRecordsSearchCache(): void {
  searchCache.clear();
}

export function checkRecordsRateLimit(
  ipHash: string,
  maxRequests = RATE_LIMIT_MAX,
  windowMs = RATE_LIMIT_WINDOW_MS
): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (rateLimitBuckets.get(ipHash) || []).filter((t) => t > cutoff);
  if (recent.length >= maxRequests) {
    rateLimitBuckets.set(ipHash, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(ipHash, recent);
  return true;
}

export function checkDistinctNameLimit(
  ipHash: string,
  rawName: string,
  maxDistinct = DISTINCT_NAMES_MAX,
  windowMs = DISTINCT_NAMES_WINDOW_MS
): boolean {
  const normalized = rawName.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return true;
  const nameHash = hashIdentifier(normalized);
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (distinctNameBuckets.get(ipHash) || []).filter(
    (entry) => entry.ts > cutoff
  );
  const distinctHashes = new Set(recent.map((e) => e.nameHash));
  if (!distinctHashes.has(nameHash) && distinctHashes.size >= maxDistinct) {
    distinctNameBuckets.set(ipHash, recent);
    return false;
  }
  recent.push({ nameHash, ts: now });
  distinctNameBuckets.set(ipHash, recent);
  return true;
}

function logDevDiagnostic(info: {
  endpoint: string;
  status: number | string;
  upstreamCode: string;
  elapsedMs: number;
  attempt: number;
  page: number;
  count: number;
}): void {
  if (process.env.NODE_ENV !== "development") return;
  console.info(
    `[records-search] endpoint=${info.endpoint} status=${info.status} code=${info.upstreamCode} elapsed=${info.elapsedMs}ms attempt=${info.attempt} page=${info.page} count=${info.count}`
  );
}

function sanitizeMessage(msg: string, searchedName?: string): string {
  let clean = msg.replace(/\s+/g, " ").trim().slice(0, 160);
  if (searchedName && searchedName.trim()) {
    clean = clean.split(searchedName.trim()).join("<NAME>");
  }
  return clean;
}

export function mapUpstreamError(
  status: number,
  bodyText = "",
  opts?: {
    elapsedMs?: number;
    partialResults?: RecordMatchCard[];
    searchedName?: string;
  }
): RecordsApiError {
  const elapsedMs = opts?.elapsedMs ?? 0;
  const partialResults = opts?.partialResults;

  let parsedCode = "";
  let parsedMsg = "";
  try {
    const j = JSON.parse(bodyText) as {
      error?: { code?: string; message?: string } | string;
      code?: string;
      message?: string;
    };
    if (j && typeof j.error === "object" && j.error) {
      parsedCode = String(j.error.code || "");
      parsedMsg = String(j.error.message || "");
    } else {
      parsedCode = String(j.code || "");
      parsedMsg = String(j.message || (typeof j.error === "string" ? j.error : ""));
    }
  } catch {
    // plain text body
  }

  const safeMsg = sanitizeMessage(parsedMsg || bodyText, opts?.searchedName);

  if (status === 401 || status === 403) {
    return new RecordsApiError({
      errorType: "UPSTREAM_AUTH",
      message: "Record search is not configured",
      status: 503,
      upstreamCode: parsedCode || `HTTP_${status}`,
      elapsedMs,
      partialResults,
    });
  }

  if (status === 402 || /insufficient\s*credits|credit/i.test(bodyText)) {
    return new RecordsApiError({
      errorType: "UPSTREAM_CREDITS",
      message: "Search limit reached for now",
      status: 402,
      upstreamCode: parsedCode || "INSUFFICIENT_CREDITS",
      elapsedMs,
      partialResults,
    });
  }

  if (status === 429) {
    return new RecordsApiError({
      errorType: "UPSTREAM_RATE_LIMIT",
      message: "Too many court record requests right now. Please wait a moment and retry.",
      status: 429,
      upstreamCode: parsedCode || "RATE_LIMITED",
      elapsedMs,
      partialResults,
    });
  }

  if (status === 400 || status === 422) {
    return new RecordsApiError({
      errorType: "UPSTREAM_BAD_REQUEST",
      message: safeMsg
        ? `Invalid search parameters (${parsedCode || status}): ${safeMsg}`
        : `Invalid search parameters (${parsedCode || status}).`,
      status: 400,
      upstreamCode: parsedCode || `HTTP_${status}`,
      elapsedMs,
      partialResults,
    });
  }

  if (status >= 500) {
    return new RecordsApiError({
      errorType: "UPSTREAM_SERVER",
      message: "The court records service returned a server error. Please retry.",
      status: 502,
      upstreamCode: parsedCode || `HTTP_${status}`,
      elapsedMs,
      partialResults,
    });
  }

  return new RecordsApiError({
    errorType: "UPSTREAM_BAD_RESPONSE",
    message: "Received an unexpected response from the court records service.",
    status: 502,
    upstreamCode: parsedCode || `HTTP_${status}`,
    elapsedMs,
    partialResults,
  });
}

export function validateRecordsSearchInput(raw: Record<string, unknown>): {
  name: string;
  stateCode: string;
  districtCode: string;
  role: RecordsRoleFilter;
  status: RecordsStatusFilter;
  matchMode: RecordsMatchMode;
} {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name.length < 3) {
    throw new RecordsApiError({
      errorType: "VALIDATION",
      message: "Please enter at least 3 characters of the name.",
      status: 400,
    });
  }

  if (raw.consent !== true) {
    throw new RecordsApiError({
      errorType: "VALIDATION",
      message:
        "Please confirm you are searching your own name or have the person's permission.",
      status: 400,
    });
  }

  const stateCode =
    typeof raw.stateCode === "string" ? raw.stateCode.trim() : "";
  const districtCode =
    stateCode && typeof raw.districtCode === "string"
      ? raw.districtCode.trim()
      : "";

  const role: RecordsRoleFilter =
    raw.role === "petitioner" || raw.role === "respondent" ? raw.role : "any";

  const status: RecordsStatusFilter =
    raw.status === "pending" || raw.status === "disposed" ? raw.status : "any";

  const matchMode: RecordsMatchMode =
    raw.matchMode === "fuzzy" ? "fuzzy" : "exact";

  return {
    name,
    stateCode,
    districtCode,
    role,
    status,
    matchMode,
  };
}

export function buildSearchQueryParams(
  input: {
    name: string;
    stateCode: string;
    districtCode: string;
    role: RecordsRoleFilter;
    status: RecordsStatusFilter;
    matchMode: RecordsMatchMode;
  },
  page: number,
  pageSize: number
): URLSearchParams {
  const params = new URLSearchParams();
  if (input.role === "petitioner") {
    params.append("petitioners", input.name);
  } else if (input.role === "respondent") {
    params.append("respondents", input.name);
  } else {
    params.append("litigants", input.name);
  }

  params.set("nameMatchMode", input.matchMode === "fuzzy" ? "fuzzy" : "all");
  if (input.stateCode) {
    params.append("stateCodes", input.stateCode);
  }
  if (input.districtCode) {
    params.append("districtCodes", input.districtCode);
  }
  params.append("courtLevels", "DC");
  params.append("courtLevels", "HC");

  if (input.status === "pending") {
    params.append("caseStatuses", "PENDING");
  } else if (input.status === "disposed") {
    params.append("caseStatuses", "DISPOSED");
  }

  params.set("sortBy", "filingDate desc");
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  return params;
}

export function parseFacetsCatalog(raw: unknown): FacetsCatalogData {
  const states: FacetOptionItem[] = [];
  const districtsByState: Record<string, FacetOptionItem[]> = {};

  if (!raw || typeof raw !== "object") {
    return { states, districtsByState };
  }

  const facetsArr = (raw as { facets?: unknown[] }).facets;
  if (!Array.isArray(facetsArr)) {
    return { states, districtsByState };
  }

  for (const facet of facetsArr) {
    if (!facet || typeof facet !== "object") continue;
    const f = facet as {
      field?: string;
      options?: Array<{
        value?: string;
        label?: string;
        key?: string;
        parents?: Record<string, string>;
      }>;
    };
    if (!Array.isArray(f.options)) continue;

    if (f.field === "stateCode") {
      for (const opt of f.options) {
        const value = String(opt.value || "").trim();
        const label = String(opt.label || value).trim();
        if (value && label) {
          states.push({ value, label, key: opt.key, parents: opt.parents });
        }
      }
    } else if (f.field === "districtCode") {
      for (const opt of f.options) {
        const value = String(opt.value || "").trim();
        const label = String(opt.label || value).trim();
        const parentState =
          opt.parents?.stateCode ||
          (opt.key && opt.key.includes("/") ? opt.key.split("/")[0] : "");
        if (value && label && parentState) {
          if (!districtsByState[parentState]) {
            districtsByState[parentState] = [];
          }
          districtsByState[parentState].push({
            value,
            label,
            key: opt.key || `${parentState}/${value}`,
            parents: { stateCode: parentState },
          });
        }
      }
    }
  }

  states.sort((a, b) => a.label.localeCompare(b.label));
  for (const list of Object.values(districtsByState)) {
    list.sort((a, b) => a.label.localeCompare(b.label));
  }

  return { states, districtsByState };
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(
  url: string,
  headers: Record<string, string>,
  opts: {
    fetcher: typeof fetch;
    endpointLabel: string;
    page: number;
    timeoutMs: number;
    searchedName?: string;
    partialResults?: RecordMatchCard[];
  }
): Promise<{ res: Response; elapsedMs: number; attempt: number }> {
  const maxRetries = 2;
  let lastErr: RecordsApiError | null = null;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const start = Date.now();
    try {
      const res = await opts.fetcher(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          ...headers,
        },
        signal: AbortSignal.timeout(opts.timeoutMs),
      });
      const elapsedMs = Date.now() - start;

      if (res.ok || res.status === 304) {
        return { res, elapsedMs, attempt };
      }

      const bodyText = await res.text().catch(() => "");
      const mapped = mapUpstreamError(res.status, bodyText, {
        elapsedMs,
        partialResults: opts.partialResults,
        searchedName: opts.searchedName,
      });

      logDevDiagnostic({
        endpoint: opts.endpointLabel,
        status: res.status,
        upstreamCode: mapped.upstreamCode,
        elapsedMs,
        attempt,
        page: opts.page,
        count: 0,
      });

      if (!isRetryableStatus(res.status) || attempt > maxRetries) {
        throw mapped;
      }
      lastErr = mapped;
    } catch (err) {
      if (err instanceof RecordsApiError) {
        throw err;
      }
      const elapsedMs = Date.now() - start;
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError");
      const mapped = new RecordsApiError({
        errorType: isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_NETWORK",
        message: isTimeout
          ? "The court records service took too long to respond. Try adding a state or district."
          : "Could not reach the court records service. Check your connection and try again.",
        status: isTimeout ? 504 : 502,
        upstreamCode: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        elapsedMs,
        partialResults: opts.partialResults,
      });

      logDevDiagnostic({
        endpoint: opts.endpointLabel,
        status: "ERR",
        upstreamCode: mapped.upstreamCode,
        elapsedMs,
        attempt,
        page: opts.page,
        count: 0,
      });

      if (attempt > maxRetries) {
        throw mapped;
      }
      lastErr = mapped;
    }

    const backoffMs = 400 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
    await sleep(backoffMs);
  }

  throw (
    lastErr ||
    new RecordsApiError({
      errorType: "UPSTREAM_NETWORK",
      message: "Could not reach the court records service.",
      status: 502,
      partialResults: opts.partialResults,
    })
  );
}

export async function getFacetsCatalog(): Promise<FacetsCatalogData> {
  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    throw new RecordsApiError({
      errorType: "CONFIG_MISSING",
      message: "Record search is not configured",
      status: 503,
    });
  }

  if (cachedFacets && cachedFacets.expiresAt > Date.now()) {
    return cachedFacets.data;
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };
  if (cachedFacets?.etag) {
    headers["If-None-Match"] = cachedFacets.etag;
  }

  const { res, elapsedMs } = await fetchWithRetry(
    `${ECOURTSINDIA_BASE}/api/partner/v2/facets/full`,
    headers,
    {
      fetcher: fetch,
      endpointLabel: "facets/full",
      page: 1,
      timeoutMs: UPSTREAM_TIMEOUT_MS,
    }
  );

  if (res.status === 304 && cachedFacets) {
    cachedFacets.expiresAt = Date.now() + FACETS_CACHE_TTL_MS;
    return cachedFacets.data;
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new RecordsApiError({
      errorType: "UPSTREAM_BAD_RESPONSE",
      message: "Received invalid JSON from the court records catalog.",
      status: 502,
      elapsedMs,
    });
  }

  const data = parseFacetsCatalog(json);
  const etag = res.headers.get("etag");

  cachedFacets = {
    etag,
    expiresAt: Date.now() + FACETS_CACHE_TTL_MS,
    data,
  };

  return data;
}

export function mapV2PageToCards(
  rawJson: unknown,
  roleFilter: RecordsRoleFilter
): {
  cards: RecordMatchCard[];
  hasNextPage: boolean;
  totalHits: number;
  facetMode: string;
} {
  if (!rawJson || typeof rawJson !== "object") {
    throw new RecordsApiError({
      errorType: "UPSTREAM_BAD_RESPONSE",
      message: "Unexpected response shape from court records service.",
      status: 502,
    });
  }

  const root = rawJson as Record<string, unknown>;
  const data = (
    root.data && typeof root.data === "object" ? root.data : root
  ) as Record<string, unknown>;

  if (!Array.isArray(data.results)) {
    throw new RecordsApiError({
      errorType: "UPSTREAM_BAD_RESPONSE",
      message: "Unexpected response shape from court records service.",
      status: 502,
    });
  }

  const enumDescs = (
    data.enumDescriptions && typeof data.enumDescriptions === "object"
      ? data.enumDescriptions
      : {}
  ) as Record<string, unknown>;
  const enumLookup = (
    enumDescs.enumLookup && typeof enumDescs.enumLookup === "object"
      ? enumDescs.enumLookup
      : {}
  ) as Record<string, Record<string, string> | undefined>;

  const caseTypeMap = enumLookup.caseType || {};
  const courtCodeMap = enumLookup.courtCode || {};
  const caseStatusMap = enumLookup.caseStatus || {};

  const cards: RecordMatchCard[] = data.results.map((item) => {
    const r = (item && typeof item === "object" ? item : {}) as Record<
      string,
      unknown
    >;
    const cnr = String(r.cnr || "").trim().toUpperCase();
    const rawCourt = String(r.courtCode || "").trim();
    const rawType = String(r.caseType || "").trim();
    const rawStatus = String(r.caseStatus || "").trim().toUpperCase();
    const mappedStatus = caseStatusMap[rawStatus] || rawStatus;

    let status: "Pending" | "Disposed" | "Unknown" = "Unknown";
    if (/pending/i.test(mappedStatus)) status = "Pending";
    else if (/disposed/i.test(mappedStatus)) status = "Disposed";

    const petitioners = Array.isArray(r.petitioners)
      ? r.petitioners.map((p) => String(p).trim()).filter(Boolean)
      : [];
    const respondents = Array.isArray(r.respondents)
      ? r.respondents.map((p) => String(p).trim()).filter(Boolean)
      : [];

    const actsRaw = r.actsAndSections;
    const actsAndSections = Array.isArray(actsRaw)
      ? actsRaw.map((a) => String(a).trim()).filter(Boolean).join("; ")
      : typeof actsRaw === "string"
      ? actsRaw.trim()
      : "";

    const filingDate = String(r.filingDate || "").slice(0, 10);
    const filingYear = /^\d{4}/.test(filingDate) ? filingDate.slice(0, 4) : "";
    const regNum = String(r.registrationNumber || "").trim();
    const rawCaseTypeMapped = caseTypeMap[rawType];
    const validMappedType =
      rawCaseTypeMapped && !/^unrecognized/i.test(rawCaseTypeMapped.trim())
        ? rawCaseTypeMapped.trim()
        : "";
    const fallbackRaw = String(
      r.caseTypeRaw || r.caseTypeName || rawType || ""
    ).trim();
    const caseType =
      validMappedType ||
      (fallbackRaw ? normalizeRawCaseType(fallbackRaw) : "Case");
    const caseTypeRaw = !validMappedType && fallbackRaw ? fallbackRaw : undefined;
    const caseNumber = regNum ? `${rawType || "Case"} ${regNum}` : cnr;

    const courtName = courtCodeMap[rawCourt] || rawCourt || "Court";
    const rawLevel = String(r.courtLevel || "").trim().toUpperCase();
    const courtLevel =
      rawLevel === "HC" || /high court/i.test(courtName)
        ? "High Court"
        : "District Court";

    let matchedAs: "petitioner" | "respondent" | null = null;
    if (roleFilter === "petitioner") matchedAs = "petitioner";
    else if (roleFilter === "respondent") matchedAs = "respondent";

    return {
      cnr,
      caseNumber,
      petitioners,
      respondents,
      courtName,
      courtLevel,
      caseType,
      caseTypeRaw,
      status,
      filingDate,
      filingYear,
      nextHearingDate: String(r.nextHearingDate || "").slice(0, 10),
      decisionDate: String(r.decisionDate || "").slice(0, 10),
      actsAndSections,
      matchedAs,
    };
  });

  return {
    cards,
    hasNextPage: Boolean(data.hasNextPage),
    totalHits: Number(data.totalHits ?? cards.length),
    facetMode: String(data.facetMode || ""),
  };
}

export function buildSearchResponseSummary(
  deduped: RecordMatchCard[],
  truncated: boolean,
  extra?: { apiTotalHits?: number; facetMode?: string }
): RecordsSearchResponse {
  let pending = 0;
  let disposed = 0;
  for (const c of deduped) {
    if (c.status === "Pending") pending++;
    else if (c.status === "Disposed") disposed++;
  }
  return {
    results: deduped,
    totalHits: deduped.length,
    apiTotalHits: extra?.apiTotalHits,
    facetMode: extra?.facetMode,
    truncated,
    statusCounts: { pending, disposed },
  };
}

export async function searchRecordsV2All(
  rawBody: Record<string, unknown>,
  clientIp: string,
  options?: {
    fetcher?: typeof fetch;
    maxResults?: number;
    pageSize?: number;
    timeoutMs?: number;
    totalBudgetMs?: number;
    onProgress?: (foundSoFar: number) => void;
    onPage?: (pageCards: RecordMatchCard[], totalSoFar: number, truncated: boolean) => void;
  }
): Promise<RecordsSearchResponse> {
  const ipHash = hashIdentifier(clientIp || "local");
  if (!checkRecordsRateLimit(ipHash)) {
    throw new RecordsApiError({
      errorType: "RATE_LIMITED",
      message:
        "You have reached the limit of 5 searches per 10 minutes. Please wait a bit before searching again.",
      status: 429,
    });
  }

  const input = validateRecordsSearchInput(rawBody);
  if (!checkDistinctNameLimit(ipHash, input.name)) {
    throw new RecordsApiError({
      errorType: "DISTINCT_NAMES_LIMIT",
      message:
        "You can search at most 3 different names per 30 minutes to help prevent bulk lookups.",
      status: 429,
    });
  }

  const apiKey = process.env.ECOURTS_API_KEY?.trim();
  if (!apiKey) {
    throw new RecordsApiError({
      errorType: "CONFIG_MISSING",
      message: "Record search is not configured",
      status: 503,
    });
  }

  const cacheKey = hashIdentifier(
    JSON.stringify({
      n: input.name.toLowerCase(),
      s: input.stateCode,
      d: input.districtCode,
      r: input.role,
      st: input.status,
      m: input.matchMode,
    })
  );

  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    options?.onPage?.(cached.data.results, cached.data.results.length, cached.data.truncated);
    options?.onProgress?.(cached.data.results.length);
    return cached.data;
  }

  const fetcher = options?.fetcher ?? fetch;
  const maxResults = options?.maxResults ?? MAX_RESULTS;
  const basePageSize =
    options?.pageSize ??
    (input.stateCode ? API_PAGE_SIZE : BROAD_FIRST_PAGE_SIZE);
  const timeoutMs = options?.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const totalBudgetMs = options?.totalBudgetMs ?? TOTAL_BUDGET_MS;
  const startedAt = Date.now();

  const seenCnrs = new Set<string>();
  const collected: RecordMatchCard[] = [];
  let page = 1;
  let truncated = false;
  let apiTotalHits = 0;
  let facetMode = "";

  while (true) {
    const remainingBudget = totalBudgetMs - (Date.now() - startedAt);
    if (remainingBudget <= 1000 && collected.length > 0) {
      truncated = true;
      break;
    }

    const pageSize =
      page === 1 ? basePageSize : options?.pageSize ?? API_PAGE_SIZE;
    const params = buildSearchQueryParams(input, page, pageSize);

    const { res, elapsedMs, attempt } = await fetchWithRetry(
      `${ECOURTSINDIA_BASE}/api/partner/v2/search?${params.toString()}`,
      { Authorization: `Bearer ${apiKey}` },
      {
        fetcher,
        endpointLabel: "v2/search",
        page,
        timeoutMs: Math.min(timeoutMs, Math.max(2000, remainingBudget)),
        searchedName: input.name,
        partialResults: collected.length > 0 ? collected : undefined,
      }
    );

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new RecordsApiError({
        errorType: "UPSTREAM_BAD_RESPONSE",
        message: "Received invalid JSON from the court records service.",
        status: 502,
        elapsedMs,
        partialResults: collected.length > 0 ? collected : undefined,
      });
    }

    const mappedPage = mapV2PageToCards(json, input.role);
    apiTotalHits = mappedPage.totalHits;
    facetMode = mappedPage.facetMode;

    logDevDiagnostic({
      endpoint: "v2/search",
      status: res.status,
      upstreamCode: "OK",
      elapsedMs,
      attempt,
      page,
      count: mappedPage.cards.length,
    });

    const newCards: RecordMatchCard[] = [];
    for (const card of mappedPage.cards) {
      const key = card.cnr || `${card.caseNumber}:${card.courtName}`;
      if (!seenCnrs.has(key)) {
        seenCnrs.add(key);
        collected.push(card);
        newCards.push(card);
        if (collected.length >= maxResults) {
          truncated = true;
          break;
        }
      }
    }

    const hitCap = collected.length >= maxResults;
    if (mappedPage.hasNextPage && hitCap) {
      truncated = true;
    }

    options?.onPage?.(newCards, collected.length, truncated);
    options?.onProgress?.(collected.length);

    if (hitCap || !mappedPage.hasNextPage || mappedPage.cards.length === 0) {
      break;
    }

    page += 1;
  }

  const finalResponse = buildSearchResponseSummary(collected, truncated, {
    apiTotalHits,
    facetMode,
  });
  searchCache.set(cacheKey, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    data: finalResponse,
  });

  return finalResponse;
}
