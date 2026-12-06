import {
  formatDateLocalized,
  formatNumberLocalized,
  formatRelativeDaysLocalized,
  translate,
  translatePlural,
  type UiLanguageCode,
} from "./i18n/index";
import type { RecordMatchCard } from "./records-search";
import type { CaseHearingEntry, CaseRecord, LanguageCode } from "./types";

function parseDateSafe(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Support YYYY-MM-DD or ISO timestamps or DD-MM-YYYY
  const ddmmyyyy = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (ddmmyyyy) {
    const d = new Date(
      Number(ddmmyyyy[3]),
      Number(ddmmyyyy[2]) - 1,
      Number(ddmmyyyy[1])
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const isoDate = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) {
    const d = new Date(
      Number(isoDate[1]),
      Number(isoDate[2]) - 1,
      Number(isoDate[3])
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a date string into a human-friendly localized date ("7 Dec 2026"),
 * with an optional relative hint ("Today", "Tomorrow", "in 2 days") for upcoming dates.
 */
export function formatHumanDate(
  raw: string,
  languageCode: UiLanguageCode = "en-IN",
  opts?: { includeRelative?: boolean; now?: Date }
): string {
  const d = parseDateSafe(raw);
  if (!d) return raw.trim() || "—";

  const formatted = formatDateLocalized(d, languageCode, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (opts?.includeRelative === false) {
    return formatted;
  }

  const now = opts?.now ?? new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const targetMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (targetMidnight.getTime() - todayMidnight.getTime()) / 86_400_000
  );

  if (diffDays >= 0 && diffDays <= 30) {
    const rel = formatRelativeDaysLocalized(diffDays, languageCode);
    const label =
      diffDays <= 1 ? rel.charAt(0).toUpperCase() + rel.slice(1) : rel;
    return `${formatted} (${label})`;
  }
  return formatted;
}

export interface FormattedHearingItem {
  heardOnRaw: string;
  heardOnLabel: string;
  purposeLabel: string;
  nextDateLabel: string;
}

/**
 * Normalizes and sorts hearing history entries newest-first,
 * using documented fields: businessOnDate, purposeOfListing, hearingDate.
 */
export function mapHearingHistory(
  entries: CaseHearingEntry[],
  languageCode: LanguageCode = "en-IN",
  now?: Date
): FormattedHearingItem[] {
  const sorted = [...entries].sort((a, b) => {
    const da = parseDateSafe(a.business || a.date)?.getTime() ?? 0;
    const db = parseDateSafe(b.business || b.date)?.getTime() ?? 0;
    return db - da;
  });

  return sorted.map((entry) => {
    const heardRaw = (entry.business || "").trim();
    const nextRaw = (entry.date || "").trim();
    const purposeRaw = (entry.purpose || "").trim();

    return {
      heardOnRaw: heardRaw,
      heardOnLabel: heardRaw
        ? formatHumanDate(heardRaw, languageCode, {
            includeRelative: false,
            now,
          })
        : "Not stated",
      purposeLabel: purposeRaw || "Not stated",
      nextDateLabel: nextRaw
        ? formatHumanDate(nextRaw, languageCode, {
            includeRelative: true,
            now,
          })
        : "None",
    };
  });
}

export interface ResultsSummaryData {
  total: number;
  pending: number;
  disposed: number;
  nextHearingDate: string | null;
  nextHearingCourt: string | null;
  summaryText: string;
}

export function buildResultsSummary(
  results: RecordMatchCard[],
  languageCode: LanguageCode = "en-IN",
  now?: Date
): ResultsSummaryData {
  const total = results.length;
  let pending = 0;
  let disposed = 0;
  let earliestTime = Infinity;
  let nextHearingDate: string | null = null;
  let nextHearingCourt: string | null = null;

  const refNow = now ?? new Date();
  const todayMs = new Date(
    refNow.getFullYear(),
    refNow.getMonth(),
    refNow.getDate()
  ).getTime();

  for (const r of results) {
    if (r.status === "Pending") pending++;
    else if (r.status === "Disposed") disposed++;

    if (r.status === "Pending" && r.nextHearingDate) {
      const d = parseDateSafe(r.nextHearingDate);
      if (d && d.getTime() >= todayMs && d.getTime() < earliestTime) {
        earliestTime = d.getTime();
        nextHearingDate = formatHumanDate(r.nextHearingDate, languageCode, {
          includeRelative: true,
          now: refNow,
        });
        nextHearingCourt = r.courtName;
      }
    }
  }

  const hasNext = Boolean(nextHearingDate && nextHearingCourt);
  const matchesText = translatePlural(
    languageCode,
    "results.summaryMatchCount",
    total,
    { count: formatNumberLocalized(total, languageCode) }
  );
  const summaryText = hasNext
    ? translate(languageCode, "results.summarySentence", {
        matchesText,
        pending: formatNumberLocalized(pending, languageCode),
        disposed: formatNumberLocalized(disposed, languageCode),
        date: nextHearingDate!,
        court: nextHearingCourt!,
      })
    : translate(languageCode, "results.summarySentenceNoNext", {
        matchesText,
        pending: formatNumberLocalized(pending, languageCode),
        disposed: formatNumberLocalized(disposed, languageCode),
      });

  return {
    total,
    pending,
    disposed,
    nextHearingDate,
    nextHearingCourt,
    summaryText,
  };
}

/**
 * Strips party names and CNRs from a CaseRecord before sending it to the AI provider.
 */
export function sanitizeCaseForAi(c: CaseRecord): CaseRecord {
  return {
    ...c,
    cnr: "WITHHELD",
    petitioners: [],
    respondents: [],
    petitioner_advocates: [],
    respondent_advocates: [],
    judges: [],
  };
}

/**
 * Builds an anonymized summary string of search results for the AI chat
 * containing ONLY counts, court names, case types, statuses, dates, and sections cited.
 * Never includes party names or CNRs.
 */
export function buildSafeResultsAiPrompt(
  results: RecordMatchCard[],
  summary: ResultsSummaryData
): string {
  const sampleLines = results.slice(0, 10).map((r, idx) => {
    const parts = [
      `#${idx + 1}: Court=${r.courtName}`,
      `Type=${r.caseType}`,
      `Status=${r.status}`,
      r.filingDate ? `Filed=${r.filingDate}` : "",
      r.nextHearingDate ? `NextHearing=${r.nextHearingDate}` : "",
      r.decisionDate ? `Decision=${r.decisionDate}` : "",
      r.actsAndSections ? `Sections=${r.actsAndSections}` : "",
    ].filter(Boolean);
    return parts.join(", ");
  });

  return [
    `I ran a court records search and got ${summary.total} possible matches (${summary.pending} pending, ${summary.disposed} decided).`,
    summary.nextHearingDate
      ? `Earliest upcoming hearing: ${summary.nextHearingDate} at ${summary.nextHearingCourt}.`
      : "",
    sampleLines.length > 0
      ? `Anonymized case list (no names or CNRs):\n${sampleLines.join("\n")}`
      : "",
    "Please explain these results in simple language, including which case has the next hearing and what Pending/Disposed mean.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function isPastDate(raw: string, now: Date = new Date()): boolean {
  const d = parseDateSafe(raw);
  if (!d) return false;
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const targetMidnight = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate()
  ).getTime();
  return targetMidnight < todayMidnight;
}

export function isRecentFiling(
  filingDate?: string,
  withinDays = 30,
  now: Date = new Date()
): boolean {
  if (!filingDate) return false;
  const d = parseDateSafe(filingDate);
  if (!d) return false;
  const diffDays = (now.getTime() - d.getTime()) / 86_400_000;
  return diffDays >= 0 && diffDays <= withinDays;
}

export function computeCaseDurationDays(
  filingDate?: string,
  decisionDate?: string,
  now: Date = new Date()
): number | null {
  if (!filingDate) return null;
  const start = parseDateSafe(filingDate);
  if (!start) return null;
  const end = decisionDate ? parseDateSafe(decisionDate) || now : now;
  const diff = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  return diff >= 0 ? diff : null;
}

const KNOWN_RAW_CASE_TYPE_MAP: Record<string, string> = {
  MISCCASE: "Miscellaneous case",
  CRLMISC: "Criminal miscellaneous",
  CR_MISC: "Criminal miscellaneous",
  CRLMP: "Criminal miscellaneous petition",
  MISC: "Miscellaneous case",
  WP_C: "Writ petition (civil)",
  WPC: "Writ petition (civil)",
  RCS: "Regular civil suit",
  RFA: "Regular first appeal",
  CC: "Criminal complaint",
  CS: "Civil suit",
  OS: "Original suit",
  OP: "Original petition",
  IA: "Interlocutory application",
  EA: "Execution application",
  EP: "Execution petition",
};

/**
 * Normalizes a raw court case type code (e.g. "MISCCASE") into readable sentence case.
 */
export function normalizeRawCaseType(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Court case";
  const upperKey = trimmed.toUpperCase().replace(/[\s-]+/g, "_");
  if (KNOWN_RAW_CASE_TYPE_MAP[upperKey]) {
    return KNOWN_RAW_CASE_TYPE_MAP[upperKey];
  }

  let spaced = trimmed
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2");

  // Split glued uppercase/lowercase legal words like MISCCASE -> MISC CASE
  spaced = spaced.replace(
    /(MISC|CIVIL|CRIMINAL|CRL|CASE|SUIT|PETITION|APPEAL|APPLICATION|COMPLAINT|EXECUTION|BAIL|WRIT|REVISION|REVIEW)(?=[A-Z])/gi,
    "$1 "
  );

  const words = spaced
    .trim()
    .split(/\s+/)
    .map((w) => {
      const u = w.toUpperCase();
      if (u === "MISC") return "miscellaneous";
      if (u === "CRL") return "criminal";
      return w.toLowerCase();
    });

  const joined = words.join(" ");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export const ROWS_PER_PAGE_OPTIONS = [5, 10, 25, 50, 100] as const;
export const DEFAULT_ROWS_PER_PAGE = 5;

export function computePageForFirstVisibleItem(
  prevPage: number,
  prevPageSize: number,
  nextPageSize: number,
  totalItems: number
): number {
  if (totalItems <= 0) return 1;
  const firstIndex = (Math.max(1, prevPage) - 1) * Math.max(1, prevPageSize);
  const maxPage = Math.max(1, Math.ceil(totalItems / Math.max(1, nextPageSize)));
  return Math.min(maxPage, Math.floor(firstIndex / Math.max(1, nextPageSize)) + 1);
}

export function formatPaginationRangeText(
  page: number,
  pageSize: number,
  totalItems: number,
  lang: UiLanguageCode = "en-IN"
): string {
  if (totalItems <= 0) return translate(lang, "results.showingEmpty");
  const start = (Math.max(1, page) - 1) * pageSize + 1;
  const end = Math.min(totalItems, Math.max(1, page) * pageSize);
  return translate(lang, "results.showingRange", {
    start: formatNumberLocalized(start, lang),
    end: formatNumberLocalized(end, lang),
    total: formatNumberLocalized(totalItems, lang),
  });
}

export interface FormattedPartiesSummary {
  isEmpty: boolean;
  firstPetitioner: string;
  extraPetitioners: number;
  firstRespondent: string;
  extraRespondents: number;
  totalParties: number;
}

export function formatPartiesSummary(
  petitioners: string[],
  respondents: string[]
): FormattedPartiesSummary {
  const cleanP = petitioners.map((s) => s.trim()).filter(Boolean);
  const cleanR = respondents.map((s) => s.trim()).filter(Boolean);
  if (cleanP.length === 0 && cleanR.length === 0) {
    return {
      isEmpty: true,
      firstPetitioner: "",
      extraPetitioners: 0,
      firstRespondent: "",
      extraRespondents: 0,
      totalParties: 0,
    };
  }
  return {
    isEmpty: false,
    firstPetitioner: cleanP[0] || "Petitioner",
    extraPetitioners: Math.max(0, cleanP.length - 1),
    firstRespondent: cleanR[0] || "Respondent",
    extraRespondents: Math.max(0, cleanR.length - 1),
    totalParties: cleanP.length + cleanR.length,
  };
}

export interface SafeCaseExplainJson {
  court: string;
  caseType: string;
  category: string | null;
  status: string;
  stage: string;
  filingDate: string | null;
  filingNumber: string | null;
  registrationDate: string | null;
  registrationNumber: string | null;
  firstHearingDate: string | null;
  lastHearingDate: string | null;
  nextHearingDate: string | null;
  isStalePendingDate: boolean;
  decisionDate: string | null;
  caseDurationDays: number | null;
  isRecentFiling: boolean;
  hearingsCount: number;
  ordersCount: number;
  hearings: Array<{
    heardOn: string | null;
    purpose: string | null;
    nextDate: string | null;
  }>;
  orders: Array<{
    date: string | null;
    kind: string;
    description: string;
  }>;
  interlocutoryApplicationsCount: number;
  noticesCount: number;
  firPoliceStation: string | null;
  firYear: string | null;
  actsAndSections: string | null;
  provisionsText: Array<{ act: string; number: string; text: string }>;
}

/**
 * Builds a structured JSON context for Explain this case containing ONLY allowed fields.
 * Never includes party names, advocate names, judge names, FIR number, or CNRs.
 */
export function buildCaseExplainPayloadJson(
  c: CaseRecord,
  now: Date = new Date()
): SafeCaseExplainJson {
  const rawNext = c.raw_next_hearing_date || (!c.is_disposed ? c.next_hearing : "");
  const isStalePendingDate = Boolean(
    !c.is_disposed && rawNext && isPastDate(rawNext, now)
  );
  const caseDurationDays = computeCaseDurationDays(
    c.filing_date,
    c.raw_decision_date,
    now
  );

  return {
    court: c.court,
    caseType: c.case_type,
    category: c.category || null,
    status: c.status,
    stage: c.stage,
    filingDate: c.filing_date || null,
    filingNumber: c.filing_number || null,
    registrationDate: c.registration_date || null,
    registrationNumber: c.registration_number || null,
    firstHearingDate: c.first_hearing_date || null,
    lastHearingDate:
      c.last_hearing && c.last_hearing !== "Not available"
        ? c.last_hearing
        : null,
    nextHearingDate: !c.is_disposed && rawNext ? rawNext : null,
    isStalePendingDate,
    decisionDate: c.raw_decision_date || null,
    caseDurationDays,
    isRecentFiling: isRecentFiling(c.filing_date, 30, now),
    hearingsCount: c.recent_hearings.length,
    ordersCount: c.orders?.length ?? 0,
    hearings: c.recent_hearings.slice(0, 15).map((h) => ({
      heardOn: h.business || null,
      purpose: h.purpose || null,
      nextDate: h.date || null,
    })),
    orders: (c.orders || []).slice(0, 10).map((o) => ({
      date: o.date || null,
      kind: o.kind,
      description: o.description.slice(0, 400),
    })),
    interlocutoryApplicationsCount:
      c.other_sections?.interlocutoryApplications?.length ?? 0,
    noticesCount: c.other_sections?.notices?.length ?? 0,
    firPoliceStation: c.fir_details?.policeStation || null,
    firYear: c.fir_details?.year || null,
    actsAndSections: c.acts_and_sections || null,
    provisionsText: (c.provision_details || []).slice(0, 3).map((p) => ({
      act: p.act,
      number: p.number,
      text: p.text.slice(0, 800),
    })),
  };
}
