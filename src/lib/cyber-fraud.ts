/**
 * Cyber fraud help: intake → urgent triage → evidence checklist → portal-ready
 * answers → follow-up tracker.
 *
 * KYR never files a complaint. The victim files it themselves on
 * cybercrime.gov.in (or by calling 1930) because the portal needs their own
 * mobile number, OTP and login. Everything here helps them prepare and follow up.
 *
 * Pure functions only (shared by the API route, the panel and the tests).
 */

export const CYBER_PORTAL_URL = "https://cybercrime.gov.in";
export const CYBER_HELPLINE = "1930";
export const CYBER_STORAGE_KEY = "kyr.cyberCase.v1";
export const MAX_DESCRIPTION_CHARS = 4000;
export const MAX_STATUS_CHARS = 1000;
/** The portal asks for a detailed description; short ones are often sent back. */
export const RECOMMENDED_NARRATIVE_CHARS = 200;
/** Money reported this soon can sometimes still be frozen in the receiving account. */
export const URGENT_WINDOW_HOURS = 72;

export const FRAUD_TYPES = [
  "upi",
  "card_banking",
  "investment",
  "job_task",
  "loan_app",
  "shopping",
  "impersonation",
  "sextortion",
  "account_hacked",
  "other",
] as const;
export type FraudType = (typeof FRAUD_TYPES)[number];

const FINANCIAL_TYPES = new Set<FraudType>([
  "upi",
  "card_banking",
  "investment",
  "job_task",
  "loan_app",
  "shopping",
  "impersonation",
]);

export interface FraudTransaction {
  /** UTR / transaction / reference id */
  reference: string;
  amount: number | null;
  date: string;
  /** Bank, wallet or app the money left from */
  fromBank: string;
  /** Where the money went: UPI id, account number, wallet */
  toAccount: string;
}

export interface SuspectDetails {
  phones: string[];
  upiIds: string[];
  urls: string[];
  emails: string[];
  bankAccounts: string[];
  socialHandles: string[];
}

export interface CyberCaseDraft {
  fraudType: FraudType;
  /** True when the victim lost money (or money was taken from an account). */
  moneyLost: boolean;
  /** YYYY-MM-DD, or "" when unknown */
  incidentDate: string;
  /** HH:MM, or "" */
  incidentTime: string;
  totalAmount: number | null;
  /** Where it happened: WhatsApp, Telegram, phone call, website… */
  platform: string;
  transactions: FraudTransaction[];
  suspect: SuspectDetails;
  /** First-person account in English, for the portal's description box. */
  narrativeEnglish: string;
  /** Short plain-language summary in the user's language, for display. */
  summaryLocal: string;
}

export type MissingField =
  | "incidentDate"
  | "amount"
  | "transactionRef"
  | "fromBank"
  | "suspectContact"
  | "platform"
  | "narrativeShort";

export function emptySuspect(): SuspectDetails {
  return {
    phones: [],
    upiIds: [],
    urls: [],
    emails: [],
    bankAccounts: [],
    socialHandles: [],
  };
}

export function emptyDraft(): CyberCaseDraft {
  return {
    fraudType: "other",
    moneyLost: false,
    incidentDate: "",
    incidentTime: "",
    totalAmount: null,
    platform: "",
    transactions: [],
    suspect: emptySuspect(),
    narrativeEnglish: "",
    summaryLocal: "",
  };
}

export function isFinancialType(t: FraudType): boolean {
  return FINANCIAL_TYPES.has(t);
}

// ---------------------------------------------------------------------------
// Heuristic extraction (works with no AI; also used to back-fill AI output)
// ---------------------------------------------------------------------------

// handle@bank, not followed by more domain characters (so emails don't match)
const UPI_RE = /\b[a-z0-9][a-z0-9._-]{0,63}@[a-z]{2,20}(?![\w-]|\.[a-z])/gi;
const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
const PHONE_RE = /(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g;
// 12-digit UPI UTRs, or "UTR/ref/transaction id: XXXX" style references
const UTR_LABELLED_RE =
  /\b(?:utr|ref(?:erence)?|txn|transaction)\s*(?:id|no\.?|number)?\s*[:#-]?\s*([a-z0-9]{8,22})\b/gi;
const UTR_BARE_RE = /\b\d{12}\b/g;
// Units must end the word ("Rs 8,000 kat gaye" is 8,000, not 8,000 thousand).
const AMOUNT_UNIT =
  "(lakh|lac|thousand|k|crore|hazaa?r|हज़ार|हजार|लाख|करोड़|ஆயிரம்|லட்சம்|হাজার|লাখ)(?![a-z\\u0900-\\u097F\\u0B80-\\u0BFF\\u0980-\\u09FF])";
const CURRENCY_BEFORE = "(?:₹|\\brs\\.?|\\binr|\\brupees?)";
const CURRENCY_AFTER =
  "(?:₹|rs\\b|rupees?\\b|rupa(?:i|iy)?ye\\b|rupay\\b|inr\\b|रुपये|रुपए|रुपया|रुपयांचे|रु\\.|ரூபாய்|ரூ\\.|টাকা)";
const NUM = "(\\d[\\d,]*(?:\\.\\d{1,2})?)";
const AMOUNT_RE = new RegExp(
  `${CURRENCY_BEFORE}\\s*${NUM}\\s*(?:${AMOUNT_UNIT})?|${NUM}\\s*(?:${AMOUNT_UNIT})?\\s*${CURRENCY_AFTER}`,
  "gi"
);
const ACCOUNT_RE = /\b(?:a\/c|account)\s*(?:no\.?|number)?\s*[:#-]?\s*(\d{9,18})\b/gi;
const HANDLE_RE = /(?:^|\s)@([a-z0-9_.]{3,30})\b/gi;

function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(v.trim());
  }
  return out;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const last10 = digits.slice(-10);
  return last10.length === 10 ? last10 : "";
}

function parseAmount(num: string, unit?: string): number | null {
  const n = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = (unit || "").toLowerCase().normalize("NFC");
  const is = (list: string[]) => list.some((w) => w.normalize("NFC") === u);
  if (is(["lakh", "lac", "लाख", "லட்சம்", "লাখ"])) return Math.round(n * 100_000);
  if (is(["crore", "करोड़"])) return Math.round(n * 10_000_000);
  if (is(["thousand", "k", "hazar", "hazaar", "हज़ार", "हजार", "ஆயிரம்", "হাজার"])) {
    return Math.round(n * 1000);
  }
  return Math.round(n * 100) / 100;
}

export function extractAmounts(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const amount = m[1] ? parseAmount(m[1], m[2]) : parseAmount(m[3], m[4]);
    if (amount !== null) out.push(amount);
  }
  return out;
}

const KNOWN_PLATFORMS: Array<[RegExp, string]> = [
  [/whats\s?app/i, "WhatsApp"],
  [/telegram/i, "Telegram"],
  [/instagram/i, "Instagram"],
  [/facebook/i, "Facebook"],
  [/linked\s?in/i, "LinkedIn"],
  [/olx/i, "OLX"],
  [/\b(?:phone|voice|video)\s?call\b|\bcalled me\b/i, "Phone call"],
  [/\bsms\b|text message/i, "SMS"],
  [/\bemail\b/i, "Email"],
];

const TYPE_KEYWORDS: Array<[RegExp, FraudType]> = [
  [/sextort|nude|intimate (?:photo|video)|morphed|blackmail/i, "sextortion"],
  [/digital arrest|cbi|customs|police officer|courier.*(?:drugs|parcel)|fedex|impersonat|pretend(?:ed|ing) to be/i, "impersonation"],
  [/invest|trading|stock|crypto|share market|ipo|returns/i, "investment"],
  [/task|like (?:videos|youtube)|part[- ]time job|work from home|job offer|rating task/i, "job_task"],
  [/loan app|instant loan|loan.*harass/i, "loan_app"],
  [/hack|password changed|account (?:taken|compromised)|otp.*(?:shared|asked)|sim swap/i, "account_hacked"],
  [/olx|bought|order(?:ed)?|delivery|seller|shopping|product/i, "shopping"],
  [/credit card|debit card|net ?banking|card (?:details|number)|cvv/i, "card_banking"],
  [/upi|gpay|google pay|phonepe|paytm|bhim|qr code|collect request/i, "upi"],
];

export function guessFraudType(text: string): FraudType {
  for (const [re, type] of TYPE_KEYWORDS) {
    if (re.test(text)) return type;
  }
  return "other";
}

/**
 * Best-effort, regex-only extraction. Never invents values: anything it cannot
 * find is left empty for the user to fill.
 */
export function extractHeuristicDraft(text: string): CyberCaseDraft {
  const draft = emptyDraft();
  const src = text.slice(0, MAX_DESCRIPTION_CHARS);

  const emails = uniq([...src.matchAll(EMAIL_RE)].map((m) => m[0]));
  const emailSet = new Set(emails.map((e) => e.toLowerCase()));
  const upiIds = uniq(
    [...src.matchAll(UPI_RE)]
      .map((m) => m[0])
      .filter((v) => !emailSet.has(v.toLowerCase()) && !/\.[a-z]{2,}$/i.test(v))
  );
  const urls = uniq([...src.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;]+$/, "")));
  const phones = uniq(
    [...src.matchAll(PHONE_RE)].map((m) => normalizePhone(m[0])).filter(Boolean)
  );
  const bankAccounts = uniq([...src.matchAll(ACCOUNT_RE)].map((m) => m[1]));
  const socialHandles = uniq(
    [...src.matchAll(HANDLE_RE)]
      .map((m) => `@${m[1]}`)
      .filter((h) => !upiIds.some((u) => u.toLowerCase().includes(h.slice(1).toLowerCase())))
  );

  const labelled = [...src.matchAll(UTR_LABELLED_RE)].map((m) => m[1]);
  const bare = [...src.matchAll(UTR_BARE_RE)].map((m) => m[0]);
  const refs = uniq([...labelled, ...bare]).filter(
    (r) => /\d/.test(r) && !phones.includes(r) && !bankAccounts.includes(r)
  );

  const amounts = extractAmounts(src);

  draft.fraudType = guessFraudType(src);
  draft.suspect = { phones, upiIds, urls, emails, bankAccounts, socialHandles };
  draft.transactions = refs.slice(0, 10).map((reference) => ({
    reference,
    amount: null,
    date: "",
    fromBank: "",
    toAccount: "",
  }));
  draft.totalAmount = amounts.length > 0 ? Math.max(...amounts) : null;
  draft.moneyLost =
    draft.totalAmount !== null ||
    /lost|deducted|debited|transferred|paid|sent money|cheated of/i.test(src);
  if (draft.moneyLost && draft.fraudType === "other") draft.fraudType = "upi";
  draft.platform = KNOWN_PLATFORMS.find(([re]) => re.test(src))?.[1] ?? "";
  draft.narrativeEnglish = "";
  return draft;
}

// ---------------------------------------------------------------------------
// AI output normalisation
// ---------------------------------------------------------------------------

function asString(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function asStringArray(v: unknown, maxItems = 10): string[] {
  if (!Array.isArray(v)) return [];
  return uniq(v.map((x) => asString(x, 200)).filter(Boolean)).slice(0, maxItems);
}

function asAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^\d.]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

/** UTR / transaction ids: 6–30 letters or digits with at least one digit. */
export function isPlausibleReference(v: string): boolean {
  return /^(?=.*\d)[A-Za-z0-9]{6,30}$/.test(v.trim());
}

function asReference(v: unknown): string {
  const s = asString(v, 40).replace(/[\s-]/g, "");
  return isPlausibleReference(s) ? s : "";
}

function asDate(v: unknown): string {
  const s = asString(v, 20);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function asTime(v: unknown): string {
  const s = asString(v, 10);
  return /^\d{2}:\d{2}$/.test(s) ? s : "";
}

/** Pulls the first JSON object out of a model reply (handles ``` fences and <think> blocks). */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function normalizeAiDraft(raw: Record<string, unknown>): CyberCaseDraft {
  const draft = emptyDraft();
  const type = asString(raw.fraudType, 40) as FraudType;
  draft.fraudType = (FRAUD_TYPES as readonly string[]).includes(type) ? type : "other";
  draft.moneyLost = raw.moneyLost === true;
  draft.incidentDate = asDate(raw.incidentDate);
  draft.incidentTime = asTime(raw.incidentTime);
  draft.totalAmount = asAmount(raw.totalAmount);
  draft.platform = asString(raw.platform, 80);
  draft.narrativeEnglish = asString(raw.narrativeEnglish, 3000);
  draft.summaryLocal = asString(raw.summaryLocal, 1200);

  const txs = Array.isArray(raw.transactions) ? raw.transactions : [];
  draft.transactions = txs
    .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === "object")
    .slice(0, 10)
    .map((t) => ({
      reference: asReference(t.reference),
      amount: asAmount(t.amount),
      date: asDate(t.date),
      fromBank: asString(t.fromBank, 80),
      toAccount: asString(t.toAccount, 80),
    }))
    .filter((t) => t.reference || t.amount !== null || t.toAccount);

  const s = (raw.suspect && typeof raw.suspect === "object" ? raw.suspect : {}) as Record<
    string,
    unknown
  >;
  draft.suspect = {
    phones: asStringArray(s.phones),
    upiIds: asStringArray(s.upiIds),
    urls: asStringArray(s.urls),
    emails: asStringArray(s.emails),
    bankAccounts: asStringArray(s.bankAccounts),
    socialHandles: asStringArray(s.socialHandles),
  };
  return draft;
}

/**
 * Keeps AI values, but only identifiers that literally appear in what the user
 * said (no hallucinated phone numbers / UTRs), and back-fills anything the
 * regex pass found that the model missed.
 */
export function mergeDrafts(
  ai: CyberCaseDraft,
  heuristic: CyberCaseDraft,
  sourceText: string
): CyberCaseDraft {
  const haystack = sourceText.toLowerCase().replace(/[\s-]/g, "");
  const appearsInSource = (v: string) => {
    const needle = v.toLowerCase().replace(/[\s-]/g, "");
    return needle.length > 0 && haystack.includes(needle.replace(/^\+91/, ""));
  };
  const keepReal = (aiVals: string[], heurVals: string[]) =>
    uniq([...aiVals.filter(appearsInSource), ...heurVals]);

  const merged: CyberCaseDraft = {
    ...ai,
    suspect: {
      phones: keepReal(ai.suspect.phones.map((p) => normalizePhone(p) || p), heuristic.suspect.phones),
      upiIds: keepReal(ai.suspect.upiIds, heuristic.suspect.upiIds),
      urls: keepReal(ai.suspect.urls, heuristic.suspect.urls),
      emails: keepReal(ai.suspect.emails, heuristic.suspect.emails),
      bankAccounts: keepReal(ai.suspect.bankAccounts, heuristic.suspect.bankAccounts),
      socialHandles: keepReal(ai.suspect.socialHandles, heuristic.suspect.socialHandles),
    },
  };

  const aiTx = ai.transactions.map((t) => ({
    ...t,
    reference: t.reference && appearsInSource(t.reference) ? t.reference : "",
  }));
  const known = new Set(aiTx.map((t) => t.reference.toLowerCase()).filter(Boolean));
  merged.transactions = [
    ...aiTx.filter((t) => t.reference || t.amount !== null || t.toAccount),
    ...heuristic.transactions.filter((t) => !known.has(t.reference.toLowerCase())),
  ].slice(0, 10);

  if (merged.totalAmount === null) merged.totalAmount = heuristic.totalAmount;
  if (!merged.platform) merged.platform = heuristic.platform;
  if (merged.fraudType === "other") merged.fraudType = heuristic.fraudType;
  merged.moneyLost = ai.moneyLost || heuristic.moneyLost;
  return merged;
}

// ---------------------------------------------------------------------------
// Triage, gaps, checklist
// ---------------------------------------------------------------------------

export type UrgencyLevel = "call_now" | "report_soon" | "standard";

export function hoursSinceIncident(draft: CyberCaseDraft, now: Date = new Date()): number | null {
  if (!draft.incidentDate) return null;
  const iso = `${draft.incidentDate}T${draft.incidentTime || "00:00"}:00`;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, (now.getTime() - t) / 3_600_000);
}

/**
 * Money lost recently (or date unknown) → call 1930 now: the sooner it is
 * reported, the better the chance the receiving account can be frozen.
 */
export function assessUrgency(draft: CyberCaseDraft, now: Date = new Date()): UrgencyLevel {
  if (!draft.moneyLost) return "standard";
  const hours = hoursSinceIncident(draft, now);
  if (hours === null || hours <= URGENT_WINDOW_HOURS) return "call_now";
  return "report_soon";
}

export function findMissingFields(draft: CyberCaseDraft): MissingField[] {
  const missing: MissingField[] = [];
  if (!draft.incidentDate) missing.push("incidentDate");
  if (draft.moneyLost) {
    if (draft.totalAmount === null) missing.push("amount");
    if (!draft.transactions.some((t) => t.reference)) missing.push("transactionRef");
    if (!draft.transactions.some((t) => t.fromBank)) missing.push("fromBank");
  }
  const s = draft.suspect;
  if (
    s.phones.length + s.upiIds.length + s.urls.length + s.emails.length +
      s.bankAccounts.length + s.socialHandles.length ===
    0
  ) {
    missing.push("suspectContact");
  }
  if (!draft.platform) missing.push("platform");
  if (draft.narrativeEnglish.trim().length < RECOMMENDED_NARRATIVE_CHARS) {
    missing.push("narrativeShort");
  }
  return missing;
}

export type EvidenceItemId =
  | "paymentScreenshots"
  | "bankStatement"
  | "bankSms"
  | "chatScreenshots"
  | "callLog"
  | "suspectProfile"
  | "websiteScreenshot"
  | "appDetails"
  | "emails"
  | "idProof"
  | "loanAppMessages"
  | "threatMessages"
  | "loginAlerts";

export function evidenceChecklist(type: FraudType, moneyLost: boolean): EvidenceItemId[] {
  const items: EvidenceItemId[] = [];
  if (moneyLost || isFinancialType(type)) {
    items.push("paymentScreenshots", "bankStatement", "bankSms");
  }
  switch (type) {
    case "investment":
    case "job_task":
      items.push("chatScreenshots", "suspectProfile", "websiteScreenshot", "appDetails");
      break;
    case "loan_app":
      items.push("appDetails", "loanAppMessages", "threatMessages", "callLog");
      break;
    case "shopping":
      items.push("websiteScreenshot", "chatScreenshots", "suspectProfile");
      break;
    case "impersonation":
      items.push("callLog", "chatScreenshots", "suspectProfile");
      break;
    case "sextortion":
      items.push("threatMessages", "suspectProfile", "callLog");
      break;
    case "account_hacked":
      items.push("loginAlerts", "emails", "chatScreenshots");
      break;
    case "card_banking":
    case "upi":
      items.push("callLog", "chatScreenshots");
      break;
    default:
      items.push("chatScreenshots", "callLog", "suspectProfile");
  }
  items.push("idProof");
  return [...new Set(items)];
}

// ---------------------------------------------------------------------------
// Portal-ready answers
// ---------------------------------------------------------------------------

/**
 * Suggested category / sub-category as worded on the National Cyber Crime
 * Reporting Portal. Shown as a suggestion: the user picks the final value there.
 */
export const PORTAL_CATEGORY: Record<FraudType, { category: string; subCategory: string }> = {
  upi: { category: "Online Financial Fraud", subCategory: "UPI Related Frauds" },
  card_banking: {
    category: "Online Financial Fraud",
    subCategory: "Debit/Credit Card Fraud / Internet Banking Related Fraud",
  },
  investment: { category: "Online Financial Fraud", subCategory: "Investment Scam / Trading Scam" },
  job_task: { category: "Online Financial Fraud", subCategory: "Online Job Fraud / Task Scam" },
  loan_app: { category: "Online Financial Fraud", subCategory: "Loan App Fraud" },
  shopping: { category: "Online Financial Fraud", subCategory: "E-commerce / Online Shopping Fraud" },
  impersonation: {
    category: "Online Financial Fraud",
    subCategory: "Fraud Call / Vishing (impersonation, 'digital arrest')",
  },
  sextortion: {
    category: "Online and Social Media Related Crime",
    subCategory: "Sextortion / Online Blackmail",
  },
  account_hacked: {
    category: "Hacking / Damage to Computer System",
    subCategory: "Email / Social Media Account Hacking",
  },
  other: { category: "Any Other Cyber Crime", subCategory: "Other" },
};

export type PortalFieldId =
  | "category"
  | "subCategory"
  | "incidentDateTime"
  | "platform"
  | "totalAmount"
  | "transactions"
  | "suspectPhones"
  | "suspectUpi"
  | "suspectAccounts"
  | "suspectUrls"
  | "suspectEmails"
  | "suspectHandles"
  | "description";

export interface PortalField {
  id: PortalFieldId;
  value: string;
}

export function formatInr(amount: number | null): string {
  if (amount === null) return "";
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatTransaction(t: FraudTransaction, i: number): string {
  const parts = [
    `${i + 1}.`,
    t.reference ? `UTR/Ref: ${t.reference}` : "",
    t.amount !== null ? `Amount: ${formatInr(t.amount)}` : "",
    t.date ? `Date: ${t.date}` : "",
    t.fromBank ? `From: ${t.fromBank}` : "",
    t.toAccount ? `To: ${t.toAccount}` : "",
  ].filter(Boolean);
  return parts.join("  ");
}

/** Values the user copies into the portal, in the order the portal asks for them. */
export function buildPortalFields(draft: CyberCaseDraft): PortalField[] {
  const cat = PORTAL_CATEGORY[draft.fraudType];
  const s = draft.suspect;
  const fields: PortalField[] = [
    { id: "category", value: cat.category },
    { id: "subCategory", value: cat.subCategory },
    {
      id: "incidentDateTime",
      value: [draft.incidentDate, draft.incidentTime].filter(Boolean).join(" "),
    },
    { id: "platform", value: draft.platform },
    { id: "totalAmount", value: draft.moneyLost ? formatInr(draft.totalAmount) : "" },
    { id: "transactions", value: draft.transactions.map(formatTransaction).join("\n") },
    { id: "suspectPhones", value: s.phones.join(", ") },
    { id: "suspectUpi", value: s.upiIds.join(", ") },
    { id: "suspectAccounts", value: s.bankAccounts.join(", ") },
    { id: "suspectUrls", value: s.urls.join("\n") },
    { id: "suspectEmails", value: s.emails.join(", ") },
    { id: "suspectHandles", value: s.socialHandles.join(", ") },
    { id: "description", value: draft.narrativeEnglish.trim() },
  ];
  return fields.filter((f) => f.value.trim().length > 0 || f.id === "description");
}

/**
 * A letter the user can review and send to their own bank. Uses [placeholders]
 * for anything KYR does not know; never fills in the user's own account details.
 */
/** RBI/2017-18/15, 6 July 2017: limited liability for unauthorised electronic transactions. */
export const RBI_LIABILITY_CIRCULAR_TEXT =
  "As per RBI circular RBI/2017-18/15 dated 6 July 2017 (Customer Protection – Limiting Liability of Customers in Unauthorised Electronic Banking Transactions)";

/** Zero liability needs a report within 3 working days (unauthorised transactions only). */
export const RBI_ZERO_LIABILITY_WORKING_DAYS = 3;

/** Whole calendar days from the incident to today; null when unknown or in the future. */
export function daysSinceIncident(incidentDate: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(incidentDate) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const days = Math.round((Date.parse(today) - Date.parse(incidentDate)) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

/**
 * Plain-text case summary for a family member who will help file. Never
 * includes the victim's own account number (the draft does not hold it).
 */
export function buildShareText(
  draft: CyberCaseDraft,
  labels: {
    heading: string;
    fraudType: string;
    date: string;
    amount: string;
    reference: string;
    sentTo: string;
    scammer: string;
    next: string;
  }
): string {
  const refs = draft.transactions.map((t) => t.reference).filter(Boolean);
  const sentTo = uniq([
    ...draft.transactions.map((t) => t.toAccount).filter(Boolean),
    ...draft.suspect.upiIds,
    ...draft.suspect.bankAccounts,
  ]);
  const scammer = uniq([...draft.suspect.phones, ...draft.suspect.urls, ...draft.suspect.socialHandles]);
  const lines = [
    labels.heading,
    draft.summaryLocal || "",
    `${labels.fraudType}`,
    draft.incidentDate ? `${labels.date}: ${draft.incidentDate}${draft.incidentTime ? ` ${draft.incidentTime}` : ""}` : "",
    draft.moneyLost && draft.totalAmount !== null ? `${labels.amount}: ${formatInr(draft.totalAmount)}` : "",
    refs.length ? `${labels.reference}: ${refs.join(", ")}` : "",
    sentTo.length ? `${labels.sentTo}: ${sentTo.join(", ")}` : "",
    scammer.length ? `${labels.scammer}: ${scammer.join(", ")}` : "",
  ].filter(Boolean);
  return [...lines, "", labels.next].join("\n");
}

// ---------------------------------------------------------------------------
// Partners (banks, cyber cells) that send victims to KYR with ?partner=<id>.
// Only ids listed here are accepted, so a link cannot make KYR show an
// arbitrary organisation's name.
// ---------------------------------------------------------------------------

export interface CyberPartner {
  id: string;
  /** Shown to the user, e.g. "Sent to you by …". */
  name: string;
  kind: "bank" | "police" | "ngo";
  /** The partner's own fraud helpline, when it has given one. */
  helpline?: string;
}

export const CYBER_PARTNERS: CyberPartner[] = [
  // Fictional partner for demos; real partners are added here after agreement.
  { id: "demo-bank", name: "KYR Demo Bank (sample partner)", kind: "bank" },
];

export function findPartner(id: string | null | undefined): CyberPartner | null {
  if (!id) return null;
  return CYBER_PARTNERS.find((p) => p.id === id.trim().toLowerCase()) ?? null;
}

export function buildBankLetter(
  draft: CyberCaseDraft,
  ackNumber = "",
  partnerBankName = ""
): string {
  const firstTx = draft.transactions[0];
  const bank = firstTx?.fromBank || partnerBankName || "[Your bank name]";
  const txLines =
    draft.transactions.length > 0
      ? draft.transactions.map(formatTransaction).join("\n")
      : "[UTR / transaction reference, amount, date and time of each transaction]";
  const lines = [
    "To,",
    "The Branch Manager / Grievance Officer,",
    `${bank}`,
    "[Branch address]",
    "",
    "Subject: Unauthorised / fraudulent transaction – request to block, raise a dispute and freeze the beneficiary account",
    "",
    "Dear Sir/Madam,",
    "",
    `I am an account holder with your bank (Account no. [your account number], registered mobile [your mobile]). I was the victim of a cyber fraud${draft.incidentDate ? ` on ${draft.incidentDate}${draft.incidentTime ? ` at about ${draft.incidentTime}` : ""}` : ""}${draft.totalAmount !== null ? ` and lost ${formatInr(draft.totalAmount)}` : ""}.`,
    "",
    "Transaction details:",
    txLines,
    "",
    draft.suspect.upiIds.length || draft.suspect.bankAccounts.length
      ? `Money was sent to: ${[...draft.suspect.upiIds, ...draft.suspect.bankAccounts].join(", ")}`
      : "Money was sent to: [beneficiary UPI ID / account number, if known]",
    "",
    "I request you to:",
    "1. Block my card / UPI / net banking access to stop further loss.",
    "2. Register a dispute for the above transaction(s) and give me a complaint reference number.",
    "3. Coordinate with the beneficiary bank to freeze / lien-mark the amount.",
    "4. Share a copy of my account statement for the period of the fraud.",
    "",
    "[Keep the next paragraph only if you did not make or approve the payment yourself. Delete it if you made the payment or shared an OTP.]",
    `${RBI_LIABILITY_CIRCULAR_TEXT}, I did not authorise ${
      draft.transactions.length > 1 ? "these transactions" : "this transaction"
    } and I request that it be handled under that circular, including crediting the disputed amount within the time it specifies.`,
    "",
    ackNumber
      ? `I have reported this on the National Cyber Crime Reporting Portal / 1930. Acknowledgement number: ${ackNumber}.`
      : "I have reported / am reporting this on the National Cyber Crime Reporting Portal (cybercrime.gov.in) / helpline 1930. Acknowledgement number: [ack number].",
    "",
    "Yours faithfully,",
    "[Your name]",
    "[Date]",
  ];
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Follow-up tracker
// ---------------------------------------------------------------------------

export type FilingChannel = "portal" | "helpline" | "police" | "bank";

export interface TrackerEntry {
  id: string;
  channel: FilingChannel;
  /** Acknowledgement / complaint / FIR number. Stays on this device only. */
  reference: string;
  /** YYYY-MM-DD */
  filedOn: string;
  note: string;
}

export interface SavedCyberCase {
  version: 1;
  description: string;
  draft: CyberCaseDraft | null;
  evidenceDone: EvidenceItemId[];
  tracker: TrackerEntry[];
  savedAt: string;
}

/** Days after filing to check status: one week, two weeks, one month. */
export const FOLLOW_UP_DAYS = [7, 14, 30] as const;

export function addDaysIso(isoDate: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function nextFollowUpDate(entry: TrackerEntry, today: string): string | null {
  for (const days of FOLLOW_UP_DAYS) {
    const due = addDaysIso(entry.filedOn, days);
    if (due && due >= today) return due;
  }
  return null;
}

export function isValidReference(ref: string): boolean {
  return /^[A-Za-z0-9/-]{4,40}$/.test(ref.trim());
}

export function validateSavedCase(raw: unknown): SavedCyberCase | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  const draft =
    r.draft && typeof r.draft === "object"
      ? normalizeAiDraft(r.draft as Record<string, unknown>)
      : null;
  const tracker = Array.isArray(r.tracker)
    ? r.tracker
        .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === "object")
        .map((t) => ({
          id: asString(t.id, 40) || String(Math.random()).slice(2, 10),
          channel: (["portal", "helpline", "police", "bank"].includes(asString(t.channel, 10))
            ? asString(t.channel, 10)
            : "portal") as FilingChannel,
          reference: asString(t.reference, 40),
          filedOn: asDate(t.filedOn),
          note: asString(t.note, 300),
        }))
        .filter((t) => t.reference && t.filedOn)
        .slice(0, 20)
    : [];
  const evidenceDone = Array.isArray(r.evidenceDone)
    ? (r.evidenceDone.filter((x) => typeof x === "string") as EvidenceItemId[])
    : [];
  return {
    version: 1,
    description: asString(r.description, MAX_DESCRIPTION_CHARS),
    draft,
    evidenceDone,
    tracker,
    savedAt: asString(r.savedAt, 40),
  };
}

export function buildFollowUpIcs(
  entry: TrackerEntry,
  labels: { summary: string; description: string },
  now: Date = new Date()
): string | null {
  const dates = FOLLOW_UP_DAYS.map((d) => addDaysIso(entry.filedOn, d)).filter(
    (d): d is string => Boolean(d)
  );
  if (dates.length === 0) return null;
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = dates.flatMap((date, i) => {
    const start = date.replace(/-/g, "");
    const end = (addDaysIso(date, 1) || date).replace(/-/g, "");
    return [
      "BEGIN:VEVENT",
      `UID:kyr-cyber-${entry.id}-${i}@knowyourright.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${esc(labels.summary)}`,
      `DESCRIPTION:${esc(labels.description)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(labels.summary)}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT",
    ];
  });
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//KYR Know Your Right//Cyber Complaint Follow-up//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n") + "\r\n"
  );
}

/** Removes identifiers before text is sent to an AI provider for a status explanation. */
export function redactIdentifiers(text: string): string {
  return text
    .replace(EMAIL_RE, "[email]")
    .replace(UPI_RE, "[upi]")
    .replace(PHONE_RE, "[phone]")
    .replace(/\b\d{8,}\b/g, "[number]")
    .replace(/\b[A-Z]{2,}\d{6,}\b/g, "[number]");
}

// ---------------------------------------------------------------------------
// Voice-guided follow-up questions
// ---------------------------------------------------------------------------

/** Missing details KYR can ask about by voice, in the order it asks them. */
export type VoiceQuestionField = Exclude<MissingField, "narrativeShort">;

const VOICE_QUESTION_ORDER: VoiceQuestionField[] = [
  "incidentDate",
  "amount",
  "transactionRef",
  "fromBank",
  "suspectContact",
  "platform",
];

/** English labels sent to the AI with each spoken answer (context, not UI). */
export const VOICE_FIELD_CONTEXT: Record<VoiceQuestionField, string> = {
  incidentDate: "Date and time of the incident",
  amount: "Total amount lost",
  transactionRef: "UTR / transaction reference number",
  fromBank: "Victim's bank or payment app the money left from",
  suspectContact: "Scammer's phone number, UPI ID, website, email or profile",
  platform: "Where it happened (call, WhatsApp, Telegram, website, app)",
};

export function voiceQuestionsFor(draft: CyberCaseDraft): VoiceQuestionField[] {
  const missing = new Set(findMissingFields(draft));
  return VOICE_QUESTION_ORDER.filter((f) => missing.has(f));
}

/** Appends spoken answers to the description so one AI call can read them in context. */
export function appendVoiceAnswers(
  description: string,
  answers: Array<{ field: VoiceQuestionField; text: string }>
): string {
  const lines = answers
    .filter((a) => a.text.trim())
    .map((a) => `${VOICE_FIELD_CONTEXT[a.field]}: ${a.text.trim()}`);
  if (lines.length === 0) return description;
  return `${description.trim()}\n\nAdditional details:\n${lines.join("\n")}`.slice(
    0,
    MAX_DESCRIPTION_CHARS
  );
}

/**
 * Fills only what is still empty in `current` from `fresh`, so values the user
 * already typed or corrected on screen are never overwritten.
 */
export function fillEmptyFields(
  current: CyberCaseDraft,
  fresh: CyberCaseDraft,
  opts: { narrativeEditedByUser?: boolean } = {}
): CyberCaseDraft {
  const merged: CyberCaseDraft = {
    ...current,
    suspect: { ...current.suspect },
    transactions: current.transactions.map((t) => ({ ...t })),
  };
  if (!merged.incidentDate) merged.incidentDate = fresh.incidentDate;
  if (!merged.incidentTime) merged.incidentTime = fresh.incidentTime;
  if (merged.totalAmount === null) merged.totalAmount = fresh.totalAmount;
  if (!merged.platform) merged.platform = fresh.platform;
  if (!merged.moneyLost && fresh.moneyLost) merged.moneyLost = true;
  if (merged.fraudType === "other") merged.fraudType = fresh.fraudType;
  // The fresh narrative already includes the spoken answers. Use it unless the
  // user has edited the narrative by hand.
  if (
    fresh.narrativeEnglish.trim() &&
    (!merged.narrativeEnglish.trim() || !opts.narrativeEditedByUser)
  ) {
    merged.narrativeEnglish = fresh.narrativeEnglish;
  }
  if (!merged.summaryLocal) merged.summaryLocal = fresh.summaryLocal;

  for (const key of Object.keys(merged.suspect) as Array<keyof SuspectDetails>) {
    merged.suspect[key] = uniq([...merged.suspect[key], ...fresh.suspect[key]]);
  }

  fresh.transactions.forEach((ft) => {
    const match = merged.transactions.find(
      (t) => (ft.reference && t.reference === ft.reference) || (!t.reference && t.amount === ft.amount)
    );
    if (match) {
      if (!match.reference) match.reference = ft.reference;
      if (match.amount === null) match.amount = ft.amount;
      if (!match.date) match.date = ft.date;
      if (!match.fromBank) match.fromBank = ft.fromBank;
      if (!match.toAccount) match.toAccount = ft.toAccount;
    } else if (merged.transactions.length < 10) {
      merged.transactions.push({ ...ft });
    }
  });
  if (merged.transactions.length === 0 && fresh.transactions.length > 0) {
    merged.transactions = fresh.transactions.map((t) => ({ ...t }));
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Routing from chat: "I was scammed / lost money online"
// ---------------------------------------------------------------------------

const FRAUD_WORDS =
  /\b(?:scam(?:med|mer)?|fraud(?:ster)?|cheated|cheating|hacked|phishing|digital arrest|sextort\w*|blackmail\w*|fake (?:call|bank|police|cbi|officer|job|loan app))\b|ठग|धोखा|फ्रॉड|स्कैम|फसवणूक|फसवले|फसवल|मोसडி|மோசடி|ஏமாற்ற|ஏமாந்த|প্রতারণা|প্রতারক|ঠকিয়ে|ঠকানো/i;

const LOSS_CONTEXT =
  /₹|\brs\.?\s?\d|\b(?:rupees?|money|lost|debited|deducted|paid|transferred|account|upi|otp|link|online|whatsapp|telegram|called me|call from)\b|पैसे|रुपये|रुपए|खाते|खात्यातून|कट गए|गंवा|पैसे गेले|ऑनलाइन|पணம்|ரூபாய்|கணக்கு|ஆன்லைன்|টাকা|অ্যাকাউন্ট|অনলাইন/i;

/** Questions about the law itself stay in chat ("what is the punishment for fraud?"). */
const LAW_QUESTION =
  /\b(?:punishment|penalty|section|sections|what is the law|which law|ipc|bns|it act)\b|सजा|धारा|कलम|தண்டனை|பிரிவு|শাস্তি|ধারা/i;

/** True when a chat message reads like a victim reporting a cyber fraud. */
export function detectCyberFraudIntent(text: string): boolean {
  const t = text.trim();
  if (t.length < 12) return false;
  if (LAW_QUESTION.test(t)) return false;
  return FRAUD_WORDS.test(t) && LOSS_CONTEXT.test(t);
}

// ---------------------------------------------------------------------------
// Voice commands on the Cyber fraud help screen
// ---------------------------------------------------------------------------

export type CyberStepIndex = 0 | 1 | 2 | 3 | 4;

export type CyberCommand =
  | { type: "next" }
  | { type: "back" }
  | { type: "goto"; step: CyberStepIndex }
  | { type: "read" }
  | { type: "ask" }
  | { type: "call" }
  | { type: "stop" }
  | { type: "help" };

/** Commands are short; anything longer is treated as the user's story. */
export const MAX_COMMAND_CHARS = 60;

// Order matters: specific commands first ("आगे की कार्रवाई" is the Follow-up
// step, not "next"; "call 1930" must not be read as "next").
const COMMAND_PATTERNS: Array<[RegExp, CyberCommand]> = [
  [/\b(?:stop|cancel|quiet|ruko|bas)\b|रुको|रुकिए|बंद करो|थांब|நிறுத்து|நிறுத்துங்கள்|থামো|থামুন|বন্ধ করো/i, { type: "stop" }],
  [/1930|\bcall\b|कॉल|फ़ोन करो|फोन करो|फोन लाव|அழை|কল করো|ফোন করো/i, { type: "call" }],
  [/\b(?:help|what can i say|commands?)\b|मदद|मदत|உதவி|সাহায্য/i, { type: "help" }],
  [/\b(?:ask|questions?|sawal)\b|सवाल|प्रश्न|கேள்வி|প্রশ্ন/i, { type: "ask" }],
  [/\b(?:read|repeat|again|padho|sunao)\b|पढ़|पढो|सुनाओ|वाच|படி|পড়|শোনাও/i, { type: "read" }],
  [/\b(?:follow ?up|track|tracker|status)\b|कार्रवाई|स्थिति|पाठपुरावा|स्थिती|தொடர்|நிலை|খোঁজ|অবস্থা/i, { type: "goto", step: 4 }],
  [/\b(?:report|portal|file|complaint)\b|पोर्टल|शिकायत|तक्रार|தளம்|புகார்|পোর্টাল|অভিযোগ/i, { type: "goto", step: 3 }],
  [/\b(?:evidence|proof|saboot)\b|सबूत|पुरावे|पुरावा|ஆதார|প্রমাণ/i, { type: "goto", step: 2 }],
  [/\b(?:details?|check)\b|विवरण|तपशील|விவர|তথ্য/i, { type: "goto", step: 1 }],
  [/\b(?:back|previous|peeche|pichhe)\b|पीछे|पिछला|मागे|பின்|முந்தைய|পিছনে|আগের/i, { type: "back" }],
  [/\b(?:next|continue|go ahead|aage|agla|agle)\b|आगे|अगला|अगले|पुढे|पुढील|அடுத்த|পরবর্তী|পরের|এগিয়ে/i, { type: "next" }],
];

/** Before a story exists, only this many words count as a command. */
export const MAX_COMMAND_WORDS_BEFORE_STORY = 4;

/**
 * Parses a short spoken command; null when it is not a command (e.g. the
 * story itself). With `storyExpected`, anything longer than a few words is the
 * story, so "एक कॉल आया, 5000 कट गए" is not read as "call 1930".
 */
export function parseCyberCommand(
  text: string,
  opts: { storyExpected?: boolean } = {}
): CyberCommand | null {
  const t = text
    .trim()
    .replace(/[.!?,।]+$/g, "")
    .replace(/^(?:hey|ok|okay)?\s*kural[,\s]*/i, "")
    .trim();
  if (!t || t.length > MAX_COMMAND_CHARS) return null;
  if (opts.storyExpected && t.split(/\s+/).length > MAX_COMMAND_WORDS_BEFORE_STORY) {
    return null;
  }
  for (const [re, cmd] of COMMAND_PATTERNS) {
    if (re.test(t)) return cmd;
  }
  return null;
}
