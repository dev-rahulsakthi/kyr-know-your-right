import type {
  CyberCaseDraft,
  CyberTransaction,
  FraudType,
  MissingFieldKey,
  SuspectDetails,
  TransactionMode,
  UrgencyLevel,
} from "../../features/cyber/types";
import { FRAUD_TYPES } from "../../features/cyber/types";
import {
  convertIndicNumerals,
  detectSensitiveCredential,
  maskAccountLast4,
  normalizeSpokenAmount,
  normalizeSpokenText,
} from "../spoken-numbers";
import type { LanguageCode } from "../types";

export const MAX_DESCRIPTION_CHARS = 4000;
export const MAX_STATUS_CHARS = 1000;
export const RECOMMENDED_NARRATIVE_CHARS = 200;
export const URGENT_WINDOW_HOURS = 72;

export function emptySuspect(): SuspectDetails {
  return {
    phones: [],
    upiIds: [],
    bankAccounts: [],
    websites: [],
    emails: [],
    socialProfiles: [],
    appNames: [],
    names: [],
  };
}

export function emptyDraft(languageCode: LanguageCode = "en-IN"): CyberCaseDraft {
  return {
    fraudType: "other",
    otherDescription: "",
    incidentDate: "",
    incidentTime: "",
    discoveredDate: "",
    moneyLost: false,
    totalAmountInr: null,
    transactions: [],
    suspect: emptySuspect(),
    narrative: "",
    languageCode,
    reportedStatus: {
      called1930: false,
      complaintAckNo: "",
      bankInformed: false,
      policeInformed: false,
    },
    evidenceDone: [],
    missingFields: ["incidentDate", "amount", "utr", "fromBankOrApp", "suspectContact", "narrativeShort"],
    urgency: "info",
    summaryLocal: "",
  };
}

function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const clean = v.trim();
    const key = clean.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

const KNOWN_UPI_PSPS = new Set([
  "okaxis", "okicici", "okhdfcbank", "oksbi", "ybl", "ibl", "axl", "paytm",
  "ptyes", "ptaxis", "pthdfc", "ptsbi", "upi", "apl", "fbl", "indus",
  "kotak", "pnb", "boi", "barodampay", "sbi", "icici", "hdfcbank", "axisbank",
  "jio", "freecharge", "ikwik", "airtel", "pingpay", "jupiteraxis", "slice",
  "cred", "fam", "naviaxis", "postbank", "mahb", "cnrb", "uboi", "federal",
]);

const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const UPI_RE = /\b[a-z0-9][a-z0-9._-]{0,63}@[a-z0-9]{2,25}(?![\w-]|\.[a-z])/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
const PHONE_RE = /(?:\+?91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g;
const UTR_LABELLED_RE =
  /\b(?:utr|rrn|ref(?:erence)?|txn|transaction)\s*(?:id|no\.?|number)?\s*[:#-]?\s*([A-Za-z0-9]{12,22})\b/gi;
const UTR_12_RE = /\b\d{12}\b/g;
const NEFT_16_RE = /\b[A-Z]{4}[A-Z0-9]{12}\b/g;
const ACCOUNT_RE = /\b(?:a\/c|acct|account)\s*(?:no\.?|number)?\s*[:#-]?\s*(\d{9,18})\b/gi;
const HANDLE_RE = /(?:^|\s)@([a-z0-9_.]{3,30})\b/gi;

const KNOWN_BANKS = [
  "SBI", "State Bank of India", "HDFC", "ICICI", "Axis", "PNB",
  "Punjab National Bank", "Bank of Baroda", "Kotak", "Canara", "Union Bank",
  "IDBI", "Yes Bank", "Indian Bank", "IndusInd",
];
const KNOWN_APPS = [
  "PhonePe", "Google Pay", "GPay", "Paytm", "BHIM", "Amazon Pay",
  "WhatsApp Pay", "Cred",
];
const SCAM_APPS = ["AnyDesk", "TeamViewer", "QuickSupport", "RustDesk"];

const AMOUNT_UNIT =
  "(lakh|lac|lakhs|thousand|k|crore|crores|hazaa?r|हज़ार|हजार|लाख|करोड़|ஆயிரம்|லட்சம்|கோடி|হাজার|লাখ|লক্ষ|কোটি)(?![a-z\\u0900-\\u097F\\u0B80-\\u0BFF\\u0980-\\u09FF])";
const CURRENCY_BEFORE = "(?:₹|\\brs\\.?|\\binr|\\brupees?)";
const CURRENCY_AFTER =
  "(?:₹|rs\\b|rupees?\\b|rupa(?:i|iy)?ye\\b|rupay\\b|inr\\b|रुपये|रुपए|रुपया|रुपयांचे|रु\\.|ரூபாய்|ரூ\\.|টাকা)";
const NUM = "(\\d[\\d,]*(?:\\.\\d{1,2})?)";
const AMOUNT_RE = new RegExp(
  `${CURRENCY_BEFORE}\\s*${NUM}\\s*(?:${AMOUNT_UNIT})?|${NUM}\\s*(?:${AMOUNT_UNIT})?\\s*${CURRENCY_AFTER}`,
  "gi"
);

function parseAmount(num: string, unit?: string): number | null {
  const n = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = (unit || "").toLowerCase().normalize("NFC");
  const is = (list: string[]) => list.some((w) => w.normalize("NFC") === u);
  if (is(["lakh", "lac", "lakhs", "लाख", "லட்சம்", "লাখ", "লক্ষ"])) return Math.round(n * 100_000);
  if (is(["crore", "crores", "करोड़", "கோடி", "কোটি"])) return Math.round(n * 10_000_000);
  if (is(["thousand", "k", "hazar", "hazaar", "हज़ार", "हजार", "ஆயிரம்", "হাজার"])) {
    return Math.round(n * 1000);
  }
  return Math.round(n * 100) / 100;
}

export function extractAmounts(text: string): number[] {
  const normalized = normalizeSpokenText(text);
  const out: number[] = [];
  for (const m of normalized.matchAll(AMOUNT_RE)) {
    const amount = m[1] ? parseAmount(m[1], m[2]) : parseAmount(m[3], m[4]);
    if (amount !== null) out.push(amount);
  }
  if (out.length === 0) {
    const spoken = normalizeSpokenAmount(normalized);
    if (spoken !== null && /thousand|lakh|crore|hazaar|hazar|लाख|हज़ार|லட்சம்|লাখ/i.test(normalized)) {
      out.push(spoken);
    }
  }
  return out;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
  जनवरी: 1, फरवरी: 2, मार्च: 3, अप्रैल: 4, मई: 5, जून: 6,
  जुलाई: 7, अगस्त: 8, सितंबर: 9, अक्टूबर: 10, नवंबर: 11, दिसंबर: 12,
  जानेवारी: 1, फेब्रुवारी: 2, एप्रिल: 4, मे: 5, जुलै: 7, ऑगस्ट: 8, सप्टेंबर: 9, ऑक्टोबर: 10, नोव्हेंबर: 11, डिसेंबर: 12,
  ஜனவரி: 1, பிப்ரவரி: 2, மார்ச்: 3, ஏப்ரல்: 4, மே: 5, ஜூன்: 6,
  ஜூலை: 7, ஆகஸ்ட்: 8, செப்டம்பர்: 9, அக்டோபர்: 10, நவம்பர்: 11, டிசம்பர்: 12,
  জানুয়ারি: 1, ফেব্রুয়ারি: 2, মার্চ: 3, এপ্রিল: 4, মে: 5, জুন: 6,
  জুলাই: 7, আগস্ট: 8, সেপ্টেম্বর: 9, অক্টোবর: 10, নভেম্বর: 11, ডিসেম্বর: 12,
};

function formatIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function extractDateAndTime(
  text: string,
  today: Date = new Date()
): { date: string; time: string } {
  const src = convertIndicNumerals(text);
  const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  let date = "";

  const isoMatch = src.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    date = isoMatch[0];
  } else {
    const dmyMatch = src.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-]((?:20)?\d{2})\b/);
    if (dmyMatch) {
      const dd = dmyMatch[1].padStart(2, "0");
      const mm = dmyMatch[2].padStart(2, "0");
      const yy = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
      date = `${yy}-${mm}-${dd}`;
    }
  }

  if (!date) {
    const monthNames = Object.keys(MONTH_MAP).join("|");
    const mRe = new RegExp(`\\b(\\d{1,2})\\s+(${monthNames})(?:\\s+(20\\d{2}))?\\b`, "i");
    const mMatch = src.match(mRe);
    if (mMatch) {
      const dd = mMatch[1].padStart(2, "0");
      const mm = String(MONTH_MAP[mMatch[2].toLowerCase()] || 1).padStart(2, "0");
      const yy = mMatch[3] || String(today.getUTCFullYear());
      date = `${yy}-${mm}-${dd}`;
    }
  }

  // "20 minutes ago", "2 hours ago", "an hour ago", "20 मिनट पहले": date and clock time from now.
  let relativeTime = "";
  if (!date) {
    const rel =
      src.match(/\b(\d{1,3}|an?)\s*(minutes?|mins?|hours?|hrs?)\s+ago\b/i) ||
      src.match(/(\d{1,3})\s*(मिनट|मिनिट|घंटे|घंटा|तास|நிமிட|மணி|মিনিট|ঘণ্টা)/);
    if (rel) {
      const n = /^an?$/i.test(rel[1]) ? 1 : Number(rel[1]);
      const isHours = /^(?:hours?|hrs?|घंटे|घंटा|तास|மணி|ঘণ্টা)$/i.test(rel[2]);
      if (n > 0 && n <= (isHours ? 23 : 600)) {
        const at = new Date(today.getTime() - n * (isHours ? 3_600_000 : 60_000));
        const pad = (v: number) => String(v).padStart(2, "0");
        date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
        relativeTime = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
      }
    }
  }

  if (!date) {
    const daysAgo = src.match(/\b(\d+)\s+days?\s+ago\b/i);
    if (daysAgo) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() - Number(daysAgo[1]));
      date = formatIsoDate(d);
    } else if (/day before yesterday|परसों|परवा|முந்தாநாள்|পরশু/i.test(src)) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() - 2);
      date = formatIsoDate(d);
    } else if (/\byesterday\b|\blast night\b|कल|काल|நேற்று|গতকাল/i.test(src)) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() - 1);
      date = formatIsoDate(d);
    } else if (/\btoday\b|\bthis morning\b|\btonight\b|\bjust now\b|आज|இன்று|আজ/i.test(src)) {
      date = formatIsoDate(base);
    }
  }

  let time = relativeTime;
  const timeMatch = src.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|बजे)?\b/i);
  if (!time && timeMatch && (timeMatch[2] || timeMatch[3])) {
    let hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2] || "0");
    const mer = (timeMatch[3] || "").toLowerCase();
    if (mer === "pm" && hh < 12) hh += 12;
    if (mer === "am" && hh === 12) hh = 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      time = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
  }

  return { date, time };
}

const FRAUD_KEYWORDS: Array<[RegExp, FraudType]> = [
  [/digital arrest|customs|cbi|ncb|courier.*(?:drugs|parcel)|fedex|police officer|थाने|कस्टम्स/i, "courier_or_digital_arrest_scam"],
  [/sextort|nude|intimate (?:photo|video)|morphed|blackmail|video call.*(?:record|viral)/i, "sextortion_or_blackmail"],
  [/anydesk|teamviewer|quicksupport|rustdesk|screen shar/i, "remote_access_app_fraud"],
  [/sim swap|sim blocked|esim/i, "sim_swap"],
  [/qr code|scan.*receive|स्कैन/i, "qr_code_scam"],
  [/electricity|power|gas|water bill|बिजली|मीटर/i, "utility_bill_scam"],
  [/lottery|prize|won a car|kbc|लॉटरी/i, "lottery_or_prize_scam"],
  [/customer care|helpline.*google|toll free.*fake/i, "fake_customer_care"],
  [/kyc|bank officer|account blocked|pan update|केवाईसी|खाता बंद/i, "fake_bank_or_kyc_call"],
  [/crypto|usdt|bitcoin|binance/i, "crypto_scam"],
  [/invest|trading|stock|share market|ipo|high return|निवेश/i, "investment_or_trading_scam"],
  [/task|like.*earn|telegram group|part[- ]time job|work from home|rating task|नौकरी/i, "job_or_task_scam"],
  [/loan app|instant loan|loan.*harass|लोन ऐप/i, "loan_app_harassment"],
  [/romance|matrimonial|shaadi|tinder/i, "romance_or_matrimonial_scam"],
  [/hack|instagram|facebook|whatsapp hacked|impersonat/i, "social_media_impersonation_or_hacked_account"],
  [/olx|refund|ordered|delivery|seller|buyer|shopping/i, "online_shopping_or_refund_fraud"],
  [/phishing|fraud link|clicked.*link|apk|लिंक/i, "phishing_link_or_sms"],
  [/\botp\b|shared.*otp|ओटीपी/i, "otp_fraud"],
  [/credit card|debit card|card fraud|cvv|कार्ड/i, "card_fraud"],
  [/upi|gpay|google pay|phonepe|paytm|bhim|collect request|यूपीआई/i, "upi_payment_fraud"],
];

export function classifyFraudType(text: string): FraudType {
  for (const [re, type] of FRAUD_KEYWORDS) {
    if (re.test(text)) return type;
  }
  return "other";
}

function normalizePhone(raw: string): string {
  const digits = convertIndicNumerals(raw).replace(/\D/g, "");
  const last10 = digits.slice(-10);
  return /^[6-9]\d{9}$/.test(last10) ? last10 : "";
}

/** Stage A: deterministic extraction (never invents any value). */
export function extractHeuristicDraft(
  text: string,
  opts: { today?: Date; languageCode?: LanguageCode } = {}
): CyberCaseDraft {
  const lang = opts.languageCode ?? "en-IN";
  const draft = emptyDraft(lang);
  const cred = detectSensitiveCredential(text);
  const src = normalizeSpokenText(cred.sanitized).slice(0, MAX_DESCRIPTION_CHARS);

  const emails = uniq([...src.matchAll(EMAIL_RE)].map((m) => m[0]));
  const emailSet = new Set(emails.map((e) => e.toLowerCase()));
  const upiIds = uniq(
    [...src.matchAll(UPI_RE)]
      .map((m) => m[0])
      .filter((v) => {
        if (emailSet.has(v.toLowerCase()) || /\.[a-z]{2,}$/i.test(v)) return false;
        const psp = v.split("@")[1]?.toLowerCase() || "";
        return KNOWN_UPI_PSPS.has(psp) || /^ok[a-z]+$/.test(psp) || psp.length >= 2;
      })
  );
  const urls = uniq([...src.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;]+$/, "")));
  const phones = uniq([...src.matchAll(PHONE_RE)].map((m) => normalizePhone(m[0])).filter(Boolean));
  const rawAccounts = uniq([...src.matchAll(ACCOUNT_RE)].map((m) => m[1]));
  const maskedOwnLast4 = rawAccounts[0] ? maskAccountLast4(rawAccounts[0]).slice(-4) : "";
  const socialProfiles = uniq(
    [...src.matchAll(HANDLE_RE)]
      .map((m) => `@${m[1]}`)
      .filter((h) => !upiIds.some((u) => u.toLowerCase().includes(h.slice(1).toLowerCase())))
  );

  const labelled = [...src.matchAll(UTR_LABELLED_RE)].map((m) => m[1]);
  const bare12 = [...src.matchAll(UTR_12_RE)].map((m) => m[0]);
  const neft16 = [...src.matchAll(NEFT_16_RE)].map((m) => m[0]);
  const refs = uniq([...labelled, ...bare12, ...neft16]).filter(
    (r) => /\d/.test(r) && !phones.includes(r) && !rawAccounts.includes(r)
  );

  const amounts = extractAmounts(src);
  const { date, time } = extractDateAndTime(src, opts.today ?? new Date());
  const detectedBanks = KNOWN_BANKS.filter((b) => new RegExp(`\\b${b}\\b`, "i").test(src));
  const detectedApps = KNOWN_APPS.filter((a) => new RegExp(`\\b${a}\\b`, "i").test(src));
  const detectedScamApps = SCAM_APPS.filter((a) => new RegExp(`\\b${a}\\b`, "i").test(src));

  const fromBankOrApp = detectedApps[0] || detectedBanks[0] || "";
  const mode: TransactionMode = upiIds.length > 0 || detectedApps.length > 0 ? "upi" : "other";

  draft.fraudType = classifyFraudType(src);
  draft.incidentDate = date;
  draft.incidentTime = time;
  draft.totalAmountInr = amounts.length > 0 ? Math.max(...amounts) : null;
  draft.moneyLost =
    draft.totalAmountInr !== null ||
    /lost|deducted|debited|transferred|paid|sent money|cheated|कट गए|गंवा|पैसे गेले|போனது|টাকা/i.test(src);

  draft.suspect = {
    phones,
    upiIds,
    bankAccounts: [],
    websites: urls,
    emails,
    socialProfiles,
    appNames: detectedScamApps,
    names: [],
  };

  draft.transactions = refs.slice(0, 10).map((utr) => ({
    amountInr: draft.totalAmountInr,
    dateTime: [date, time].filter(Boolean).join(" "),
    mode,
    utr,
    fromBankOrApp,
    fromAccountLast4: maskedOwnLast4,
    toAccountOrUpiId: upiIds[0] || "",
    toBank: "",
  }));

  if (draft.transactions.length === 0 && (draft.totalAmountInr !== null || fromBankOrApp || maskedOwnLast4)) {
    draft.transactions = [
      {
        amountInr: draft.totalAmountInr,
        dateTime: [date, time].filter(Boolean).join(" "),
        mode,
        utr: "",
        fromBankOrApp,
        fromAccountLast4: maskedOwnLast4,
        toAccountOrUpiId: upiIds[0] || "",
        toBank: "",
      },
    ];
  }

  draft.narrative = cred.sanitized
    .replace(ACCOUNT_RE, (_m, acct: string) => `A/c ${maskAccountLast4(acct)}`)
    .trim();
  draft.urgency = assessUrgency(draft, opts.today ?? new Date());
  draft.missingFields = findMissingFields(draft);
  return draft;
}

export function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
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

function identifierAppearsInInput(id: string, normalizedInput: string): boolean {
  const cleanId = id.replace(/[\s-]/g, "").toLowerCase();
  if (!cleanId) return false;
  const compactInput = normalizedInput.replace(/[\s-]/g, "").toLowerCase();
  return compactInput.includes(cleanId);
}

/** Stage C: merges AI output with Stage A heuristic, dropping any AI identifier not in input. */
export function mergeDrafts(
  aiRaw: Record<string, unknown>,
  heuristic: CyberCaseDraft,
  rawInput: string,
  now: Date = new Date()
): CyberCaseDraft {
  const normalizedInput = normalizeSpokenText(detectSensitiveCredential(rawInput).sanitized);
  const filterKnown = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? uniq(
          arr
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter((v) => v && identifierAppearsInInput(v, normalizedInput))
        )
      : [];

  const aiFraud =
    typeof aiRaw.fraudType === "string" &&
    (FRAUD_TYPES as readonly string[]).includes(aiRaw.fraudType)
      ? (aiRaw.fraudType as FraudType)
      : heuristic.fraudType;

  const aiSuspect = (aiRaw.suspect && typeof aiRaw.suspect === "object"
    ? aiRaw.suspect
    : {}) as Record<string, unknown>;

  const mergedSuspect: SuspectDetails = {
    phones: uniq([...heuristic.suspect.phones, ...filterKnown(aiSuspect.phones)]),
    upiIds: uniq([...heuristic.suspect.upiIds, ...filterKnown(aiSuspect.upiIds)]),
    bankAccounts: uniq([...heuristic.suspect.bankAccounts, ...filterKnown(aiSuspect.bankAccounts)]),
    websites: uniq([...heuristic.suspect.websites, ...filterKnown(aiSuspect.websites)]),
    emails: uniq([...heuristic.suspect.emails, ...filterKnown(aiSuspect.emails)]),
    socialProfiles: uniq([...heuristic.suspect.socialProfiles, ...filterKnown(aiSuspect.socialProfiles)]),
    appNames: uniq([...heuristic.suspect.appNames, ...filterKnown(aiSuspect.appNames)]),
    names: uniq([...heuristic.suspect.names, ...filterKnown(aiSuspect.names)]),
  };

  const aiTxs: CyberTransaction[] = Array.isArray(aiRaw.transactions)
    ? aiRaw.transactions
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
        .map((t) => {
          const utr =
            typeof t.utr === "string" && identifierAppearsInInput(t.utr, normalizedInput)
              ? t.utr.replace(/[\s-]/g, "")
              : "";
          const toAcc =
            typeof t.toAccountOrUpiId === "string" &&
            identifierAppearsInInput(t.toAccountOrUpiId, normalizedInput)
              ? t.toAccountOrUpiId.trim()
              : "";
          return {
            amountInr: typeof t.amountInr === "number" && t.amountInr > 0 ? t.amountInr : null,
            dateTime: typeof t.dateTime === "string" ? t.dateTime.trim() : "",
            mode: (typeof t.mode === "string" ? t.mode : "other") as TransactionMode,
            utr,
            fromBankOrApp: typeof t.fromBankOrApp === "string" ? t.fromBankOrApp.trim() : "",
            fromAccountLast4:
              typeof t.fromAccountLast4 === "string"
                ? maskAccountLast4(t.fromAccountLast4).slice(-4)
                : "",
            toAccountOrUpiId: toAcc,
            toBank: typeof t.toBank === "string" ? t.toBank.trim() : "",
          };
        })
    : [];

  const transactions = heuristic.transactions.length > 0 ? [...heuristic.transactions] : aiTxs;
  if (heuristic.transactions.length > 0 && aiTxs.length > 0) {
    transactions[0] = {
      ...aiTxs[0],
      ...heuristic.transactions[0],
      utr: heuristic.transactions[0].utr || aiTxs[0].utr,
      fromBankOrApp: heuristic.transactions[0].fromBankOrApp || aiTxs[0].fromBankOrApp,
      toAccountOrUpiId: heuristic.transactions[0].toAccountOrUpiId || aiTxs[0].toAccountOrUpiId,
      needsCheck:
        Boolean(heuristic.transactions[0].utr && aiTxs[0].utr && heuristic.transactions[0].utr !== aiTxs[0].utr),
    };
  }

  const draft: CyberCaseDraft = {
    ...heuristic,
    fraudType: aiFraud !== "other" ? aiFraud : heuristic.fraudType,
    incidentDate:
      typeof aiRaw.incidentDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(aiRaw.incidentDate)
        ? aiRaw.incidentDate
        : heuristic.incidentDate,
    incidentTime:
      typeof aiRaw.incidentTime === "string" && /^\d{2}:\d{2}$/.test(aiRaw.incidentTime)
        ? aiRaw.incidentTime
        : heuristic.incidentTime,
    totalAmountInr:
      typeof aiRaw.totalAmountInr === "number" && aiRaw.totalAmountInr > 0
        ? aiRaw.totalAmountInr
        : heuristic.totalAmountInr,
    moneyLost: typeof aiRaw.moneyLost === "boolean" ? aiRaw.moneyLost : heuristic.moneyLost,
    transactions,
    suspect: mergedSuspect,
    narrative:
      typeof aiRaw.narrative === "string" && aiRaw.narrative.trim()
        ? detectSensitiveCredential(aiRaw.narrative.trim()).sanitized
        : heuristic.narrative,
    summaryLocal:
      typeof aiRaw.summaryLocal === "string" ? aiRaw.summaryLocal.trim() : "",
  };

  draft.urgency = assessUrgency(draft, now);
  draft.missingFields = findMissingFields(draft);
  return draft;
}

export function assessUrgency(draft: CyberCaseDraft, now: Date = new Date()): UrgencyLevel {
  if (!draft.moneyLost) return "info";
  if (!draft.incidentDate) return "call_now";
  const dt = new Date(`${draft.incidentDate}T${draft.incidentTime || "12:00"}:00Z`);
  if (Number.isNaN(dt.getTime())) return "call_now";
  const hours = (now.getTime() - dt.getTime()) / 3_600_000;
  return hours <= URGENT_WINDOW_HOURS ? "call_now" : "report_soon";
}

/** Counts working days (Mon–Fri; excludes Saturdays and Sundays; bank holidays not counted). */
export function workingDaysBetween(startIso: string, endIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return null;
  }
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (end <= start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur < end) {
    cur.setUTCDate(cur.getUTCDate() + 1);
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

export function findMissingFields(draft: CyberCaseDraft): MissingFieldKey[] {
  const missing: MissingFieldKey[] = [];
  if (!draft.incidentDate) missing.push("incidentDate");
  if (draft.moneyLost && draft.totalAmountInr === null) missing.push("amount");
  if (draft.moneyLost && !draft.transactions.some((t) => Boolean(t.utr))) missing.push("utr");
  if (draft.moneyLost && !draft.transactions.some((t) => Boolean(t.fromBankOrApp))) {
    missing.push("fromBankOrApp");
  }
  const hasSuspect =
    draft.suspect.phones.length > 0 ||
    draft.suspect.upiIds.length > 0 ||
    draft.suspect.websites.length > 0 ||
    draft.suspect.bankAccounts.length > 0 ||
    draft.suspect.emails.length > 0 ||
    draft.suspect.socialProfiles.length > 0;
  if (!hasSuspect) missing.push("suspectContact");
  if (draft.narrative.trim().length < RECOMMENDED_NARRATIVE_CHARS) {
    missing.push("narrativeShort");
  }
  return missing;
}

export type VoiceQuestionField = Exclude<MissingFieldKey, "narrativeShort">;

const VOICE_QUESTION_ORDER: VoiceQuestionField[] = [
  "incidentDate",
  "amount",
  "utr",
  "fromBankOrApp",
  "suspectContact",
];

export const VOICE_FIELD_CONTEXT: Record<VoiceQuestionField, string> = {
  incidentDate: "Date and time of the incident",
  amount: "Total amount lost",
  utr: "UTR or transaction reference number",
  fromBankOrApp: "Your bank or payment app",
  suspectContact: "Scammer's phone number, UPI ID, or website",
};

export function voiceQuestionsFor(draft: CyberCaseDraft): VoiceQuestionField[] {
  const missing = new Set(findMissingFields(draft));
  return VOICE_QUESTION_ORDER.filter((f) => missing.has(f));
}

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
  if (merged.totalAmountInr === null) merged.totalAmountInr = fresh.totalAmountInr;
  if (!merged.moneyLost && fresh.moneyLost) merged.moneyLost = true;
  if (merged.fraudType === "other") merged.fraudType = fresh.fraudType;
  if (
    fresh.narrative.trim() &&
    (!merged.narrative.trim() || !opts.narrativeEditedByUser)
  ) {
    merged.narrative = fresh.narrative;
  }
  if (!merged.summaryLocal) merged.summaryLocal = fresh.summaryLocal;

  for (const key of Object.keys(merged.suspect) as Array<keyof SuspectDetails>) {
    merged.suspect[key] = uniq([...merged.suspect[key], ...fresh.suspect[key]]);
  }
  if (merged.transactions.length === 0 && fresh.transactions.length > 0) {
    merged.transactions = fresh.transactions.map((t) => ({ ...t }));
  } else if (merged.transactions.length > 0 && fresh.transactions.length > 0) {
    merged.transactions[0] = {
      ...merged.transactions[0],
      utr: merged.transactions[0].utr || fresh.transactions[0].utr,
      fromBankOrApp:
        merged.transactions[0].fromBankOrApp || fresh.transactions[0].fromBankOrApp,
      amountInr: merged.transactions[0].amountInr ?? fresh.transactions[0].amountInr,
      toAccountOrUpiId:
        merged.transactions[0].toAccountOrUpiId || fresh.transactions[0].toAccountOrUpiId,
    };
  }
  merged.urgency = assessUrgency(merged);
  merged.missingFields = findMissingFields(merged);
  return merged;
}

const FRAUD_INTENT_WORDS =
  /\b(?:scam(?:med|mer)?|fraud(?:ster)?|cheated|cheating|hacked|phishing|digital arrest|sextort\w*|blackmail\w*|fake (?:call|bank|police|cbi|officer|job|loan app))\b|ठग|धोखा|फ्रॉड|स्कैम|फसवणूक|फसवले|மோசடி|ஏமாற்ற|ஏமாந்த|প্রতারণা|প্রতারক|ঠকিয়ে/i;

const LOSS_CONTEXT =
  /₹|\brs\.?\s?\d|\b(?:rupees?|money|lost|debited|deducted|paid|transferred|account|upi|otp|link|online|whatsapp|telegram|called me|call from)\b|पैसे|रुपये|खाते|कट गए|ऑनलाइन|पணம்|ரூபாய்|টাকা|অ্যাকাউন্ট/i;

const LAW_QUESTION =
  /\b(?:punishment|penalty|section|sections|what is the law|which law|ipc|bns|it act)\b|सजा|धारा|कलम|தண்டனை|பிரிவு|শাস্তি|ধারা/i;

export function detectCyberFraudIntent(text: string): boolean {
  const t = text.trim();
  if (t.length < 12) return false;
  if (LAW_QUESTION.test(t)) return false;
  if (/\b(?:i (?:was|got) scammed|cyber fraud help)\b/i.test(t)) return true;
  return FRAUD_INTENT_WORDS.test(t) && LOSS_CONTEXT.test(t);
}
