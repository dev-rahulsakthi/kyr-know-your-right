import type {
  CyberCaseDraft,
  CyberPartner,
  CyberStepIndex,
  FraudType,
  TrackerEntry,
} from "../../features/cyber/types";
import { escapeIcsText, foldIcsLine } from "../ics";
import { maskAccountLast4 } from "../spoken-numbers";

export const FOLLOW_UP_DAYS = [7, 14, 30] as const;

export type EvidenceItemId =
  | "chatScreenshots"
  | "bankSms"
  | "callLog"
  | "paymentScreenshots"
  | "bankStatement"
  | "suspectDetails"
  | "appScreenshots"
  | "dateTimeNotes"
  | "doNotReset"
  | "sextortionKeep"
  | "loanAppPermissions"
  | "remoteAccessClean";

export function evidenceChecklist(type: FraudType, moneyLost: boolean): EvidenceItemId[] {
  const items: EvidenceItemId[] = [
    "chatScreenshots",
    "bankSms",
    "callLog",
    "suspectDetails",
    "appScreenshots",
    "dateTimeNotes",
    "doNotReset",
  ];
  if (moneyLost) {
    items.splice(3, 0, "paymentScreenshots", "bankStatement");
  }
  if (type === "sextortion_or_blackmail") {
    items.push("sextortionKeep");
  }
  if (type === "loan_app_harassment") {
    items.push("loanAppPermissions");
  }
  if (type === "remote_access_app_fraud") {
    items.push("remoteAccessClean");
  }
  return items;
}

export function formatInr(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return "";
  return `₹${amount.toLocaleString("en-IN")}`;
}

export interface PortalField {
  id:
    | "category"
    | "incidentDateTime"
    | "totalAmount"
    | "transactions"
    | "suspectPhones"
    | "suspectUpi"
    | "suspectUrls"
    | "suspectAccounts"
    | "narrative";
  value: string;
}

export function buildPortalFields(draft: CyberCaseDraft): PortalField[] {
  const txSummary = draft.transactions
    .map((t) => {
      const parts = [
        t.mode.toUpperCase(),
        t.amountInr !== null ? formatInr(t.amountInr) : "",
        t.utr ? `UTR: ${t.utr}` : "",
        t.fromBankOrApp ? `From: ${t.fromBankOrApp}` : "",
        t.fromAccountLast4 ? `A/c ending ${t.fromAccountLast4}` : "",
        t.toAccountOrUpiId ? `To: ${t.toAccountOrUpiId}` : "",
      ].filter(Boolean);
      return parts.join(" | ");
    })
    .filter(Boolean)
    .join("\n");

  return [
    { id: "category", value: draft.fraudType.replace(/_/g, " ") },
    {
      id: "incidentDateTime",
      value: [draft.incidentDate, draft.incidentTime].filter(Boolean).join(" "),
    },
    { id: "totalAmount", value: formatInr(draft.totalAmountInr) },
    { id: "transactions", value: txSummary },
    { id: "suspectPhones", value: draft.suspect.phones.join(", ") },
    { id: "suspectUpi", value: draft.suspect.upiIds.join(", ") },
    { id: "suspectUrls", value: draft.suspect.websites.join(", ") },
    {
      id: "suspectAccounts",
      value: draft.suspect.bankAccounts.map((a) => maskAccountLast4(a) || a).join(", "),
    },
    { id: "narrative", value: draft.narrative },
  ];
}

export function buildBankLetter(
  draft: CyberCaseDraft,
  opts: {
    partner?: CyberPartner | null;
    todayIso: string;
    heading?: string;
    rbiLine?: string;
  }
): string {
  const toLines = opts.partner?.letterAddressLines?.length
    ? opts.partner.letterAddressLines
    : ["To,", "The Branch Manager / Nodal Officer,", "[Bank Name]", "[Branch Address]"];

  const txLines =
    draft.transactions.length > 0
      ? draft.transactions.map(
          (t, i) =>
            `${i + 1}. Amount: ${formatInr(t.amountInr) || "[Amount]"} | Date/Time: ${
              t.dateTime || [draft.incidentDate, draft.incidentTime].filter(Boolean).join(" ") || "[Date]"
            } | Mode: ${t.mode.toUpperCase()} | UTR/Ref: ${t.utr || "[UTR]"} | Account ending: ${
              t.fromAccountLast4 ? `XXXX${t.fromAccountLast4}` : "[XXXX]"
            } | Beneficiary: ${t.toAccountOrUpiId || "[UPI/Account]"}`
        )
      : [
          `1. Amount: ${formatInr(draft.totalAmountInr) || "[Amount]"} | Date: ${
            draft.incidentDate || "[Date]"
          } | UTR/Ref: [UTR]`,
        ];

  const heading = opts.heading || "Subject: Request to report and freeze suspected fraudulent transaction(s)";
  const rbiNote =
    opts.rbiLine ||
    "I request you to examine this under RBI guidelines on customer protection (RBI/2017-18/15; please verify applicable circular reference with the bank).";

  return [
    ...toLines,
    `Date: ${opts.todayIso}`,
    "",
    heading,
    "",
    "Respected Sir/Madam,",
    "",
    "I am writing to report suspected unauthorised / fraudulent transaction(s) from my account and request immediate action:",
    "",
    "Incident summary:",
    (draft.narrative || "[Brief summary of what happened]").replace(
      /\b(?:a\/c|acct|account)\s*(?:no\.?|number)?\s*[:#-]?\s*(\d{9,18})\b/gi,
      (_m, acct: string) => `A/c ${maskAccountLast4(acct)}`
    ),
    "",
    "Transaction details:",
    ...txLines,
    "",
    "I request you to:",
    "1. Block or freeze the beneficiary account / UPI trail as per bank and NPCI procedures.",
    "2. Take steps to recover or reverse the amount as your bank's policy and rules allow.",
    "3. Share the transaction trail and beneficiary bank details for police / cyber cell follow-up.",
    "4. Provide a written acknowledgement with complaint reference number.",
    "",
    rbiNote,
    "",
    "Sincerely,",
    "[Your Name]",
    "[Your Mobile Number]",
    "[Your Account Number - last 4 digits only if sharing copy]",
  ].join("\n");
}

export function buildPoliceSummary(draft: CyberCaseDraft, todayIso: string): string {
  return [
    `Date: ${todayIso}`,
    `Incident Date/Time: ${[draft.incidentDate, draft.incidentTime].filter(Boolean).join(" ") || "Not stated"}`,
    `Category: ${draft.fraudType.replace(/_/g, " ")}`,
    `Total Amount Lost: ${formatInr(draft.totalAmountInr) || "Not stated"}`,
    `Transactions: ${draft.transactions.map((t) => `${formatInr(t.amountInr)} (${t.utr || "No UTR"})`).join("; ") || "None"}`,
    `Suspect Phone(s): ${draft.suspect.phones.join(", ") || "None"}`,
    `Suspect UPI ID(s): ${draft.suspect.upiIds.join(", ") || "None"}`,
    `Suspect Website(s): ${draft.suspect.websites.join(", ") || "None"}`,
    "",
    "Account of Incident:",
    draft.narrative || "[Describe what happened]",
    "",
    "Note: Please issue a written acknowledgement / receipt for this complaint.",
  ].join("\n");
}

/** Excludes personal identifiers by default so it is safe to share with family. */
export function buildShareText(
  draft: CyberCaseDraft,
  labels: { heading: string; fraudType: string; date: string; amount: string; next: string }
): string {
  return [
    labels.heading,
    `${labels.fraudType}`,
    `${labels.date}: ${draft.incidentDate || "-"}`,
    `${labels.amount}: ${formatInr(draft.totalAmountInr) || "-"}`,
    labels.next,
  ].join("\n");
}

export function addDaysIso(isoDate: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nextFollowUpDate(entry: TrackerEntry, todayIso: string): string | null {
  for (const offset of FOLLOW_UP_DAYS) {
    const dt = addDaysIso(entry.filedOn, offset);
    if (dt && dt >= todayIso) return dt;
  }
  return null;
}

/**
 * Generates an RFC 5545 .ics calendar file with NO personal data or identifiers,
 * using only "Check your cyber fraud complaint status".
 */
export function buildFollowUpIcs(entry: TrackerEntry): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.filedOn)) return null;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//KYR Know Your Right//Cyber Follow-up//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  const stamp = `${entry.filedOn.replace(/-/g, "")}T090000Z`;
  for (const offset of FOLLOW_UP_DAYS) {
    const dt = addDaysIso(entry.filedOn, offset);
    if (!dt) continue;
    const ymd = dt.replace(/-/g, "");
    const nextDt = addDaysIso(dt, 1)?.replace(/-/g, "") || ymd;
    lines.push("BEGIN:VEVENT");
    lines.push(foldIcsLine(`UID:kyr-cyber-${entry.id}-${offset}@kyr.local`));
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
    lines.push(`DTEND;VALUE=DATE:${nextDt}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText("Check your cyber fraud complaint status")}`));
    lines.push(
      foldIcsLine(
        `DESCRIPTION:${escapeIcsText("Check your cyber fraud complaint status on cybercrime.gov.in or call 1930.")}`
      )
    );
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function redactIdentifiers(text: string): string {
  return text
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[EMAIL]")
    .replace(/\b[a-z0-9._-]+@[a-z]{2,20}\b/gi, "[UPI]")
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g, "[PHONE]")
    .replace(/\b\d{9,18}\b/g, "[NUMBER]");
}

export type CyberEditableVoiceField =
  | "amount"
  | "incidentDate"
  | "incidentTime"
  | "fromBankOrApp"
  | "utr"
  | "upi"
  | "phone";

export type CyberCommand =
  | { type: "next" }
  | { type: "back" }
  | { type: "goto"; step: CyberStepIndex }
  | { type: "read" }
  | { type: "repeat" }
  | { type: "ask" }
  | { type: "call" }
  | { type: "stop" }
  | { type: "help" }
  | { type: "yes" }
  | { type: "no" }
  | { type: "correct" }
  | { type: "skip" }
  | { type: "slower" }
  | { type: "faster" }
  | { type: "copy" }
  | { type: "copy_all" }
  | { type: "copy_bank_letter" }
  | { type: "download_reminders" }
  | { type: "done" }
  | { type: "start_over" }
  | { type: "set_field"; field: CyberEditableVoiceField; value: string };

export const MAX_COMMAND_CHARS = 60;
export const MAX_COMMAND_WORDS_BEFORE_STORY = 4;

const COMMAND_PATTERNS: Array<[RegExp, CyberCommand]> = [
  [/\b(?:stop|cancel|quiet|ruko|bas)\b|रुको|रुकिए|बंद करो|थांब|நிறுத்து|நிறுத்துங்கள்|থামো|থামুন|বন্ধ করো/i, { type: "stop" }],
  [/1930|\bcall(?: helpline)?\b|कॉल|फ़ोन करो|फोन करो|फोन लाव|அழை|কল করো|ফোন করো/i, { type: "call" }],
  [/\b(?:start over|reset|new complaint)\b|फिर से शुरू|नए सिरे से|पुन्हा सुरू|மீண்டும் தொடங்கு|আবার শুরু/i, { type: "start_over" }],
  [/\b(?:copy (?:the )?bank letter|copy letter)\b|बैंक पत्र कॉपी|बँक पत्र कॉपी|வங்கி கடிதம் நகலெடு|ব্যাংক চিঠি কপি/i, { type: "copy_bank_letter" }],
  [/\b(?:copy all|copy complaint|copy details)\b|शिकायत कॉपी|सब कॉपी|तक्रार कॉपी|புகார் நகலெடு|অভিযোগ কপি/i, { type: "copy_all" }],
  [/\b(?:download reminders?|add reminders?)\b|रिमाइंडर डाउनलोड|स्मरणपत्र|நினைவூட்டல்|রিমাইন্ডার/i, { type: "download_reminders" }],
  [/\bcopy\b|कॉपी|நகலெடு|কপি/i, { type: "copy" }],
  [/\b(?:i'?m done|i am done|done|finished)\b|हो गया|पूर्ण झाले|முடிந்தது|হয়ে গেছে|শেষ/i, { type: "done" }],
  [/\b(?:slower|slow down|speak slowly|dheere)\b|आराम से|धीरे|हळू|மெதுவாக|ধীরে|আস্তে/i, { type: "slower" }],
  [/\b(?:faster|speed up|speak faster|tez)\b|जल्दी|तेज़|वेगाने|வேகமாக|দ্রুত|তাড়াতাড়ি/i, { type: "faster" }],
  [/\b(?:correct it|change it|fix it|galat hai|badlo)\b|गलत है|बदलो|माहिती बदला|மாற்று|தவறானது|বদলাও|সংশোধন/i, { type: "correct" }],
  [/\b(?:skip|leave it|don'?t know|dont know|chhodo)\b|छोड़ो|नहीं पता|सोडा|माहीत नाही|தவிர்|தெரியாது|বাদ দাও|জানি না/i, { type: "skip" }],
  [/\b(?:repeat|say again|pardon|dobara|phir se)\b|दोबारा|फिर से|पुन्हा सांग|மீண்டும்|திரும்பச் சொல்|আবার বলুন|আবার/i, { type: "repeat" }],
  [/\b(?:yes|yeah|yep|correct|right|haan|ha|ji)\b|हाँ|हां|जी|होय|बरोबर|ஆம்|ஆமா|சரி|হ্যাঁ|ঠিক|সঠিক/i, { type: "yes" }],
  [/\b(?:no|nope|wrong|nahi|nahin|na)\b|नहीं|नाही|चूक|இல்லை|தவறு|না|ভুল/i, { type: "no" }],
  [/\b(?:help|what can i say|commands?)\b|मदद|मदत|உதவி|সাহায্য/i, { type: "help" }],
  [/\b(?:ask|questions?|sawal)\b|सवाल|प्रश्न|கேள்வி|প্রশ্ন/i, { type: "ask" }],
  [/\b(?:read|padho|sunao)\b|पढ़|पढो|सुनाओ|वाच|படி|পড়|শোনাও/i, { type: "read" }],
  [/\b(?:follow ?up|track|tracker|status)\b|कार्रवाई|स्थिति|पाठपुरावा|स्थिती|தொடர்|நிலை|খোঁজ|অবস্থা/i, { type: "goto", step: 4 }],
  [/\b(?:report|portal|file|complaint)\b|पोर्टल|शिकायत|तक्रार|தளம்|புகார்|পোর্টাল|অভিযোগ/i, { type: "goto", step: 3 }],
  [/\b(?:evidence|proof|saboot)\b|सबूत|पुरावे|पुरावा|ஆதார|প্রমাণ/i, { type: "goto", step: 2 }],
  [/\b(?:details?|check)\b|विवरण|तपशील|விவர|তথ্য/i, { type: "goto", step: 1 }],
  [/\b(?:back|previous|peeche|pichhe)\b|पीछे|पिछला|मागे|பின்|முந்தைய|পিছনে|আগের/i, { type: "back" }],
  [/\b(?:next|continue|go ahead|aage|agla|agle)\b|आगे|अगला|अगले|पुढे|पुढील|அடுத்த|পরবর্তী|পরের|এগিয়ে/i, { type: "next" }],
];

const SET_FIELD_RE =
  /^(?:change|set|update|fix|edit)\s+(?:the\s+)?(amount|date|time|bank|app|utr|reference|upi(?:\s*id)?|phone(?:\s*number)?)\s+(?:to|as)\s+(.+)$/i;

function mapVoiceFieldName(raw: string): CyberEditableVoiceField | null {
  const k = raw.toLowerCase().replace(/\s+/g, "");
  if (k === "amount") return "amount";
  if (k === "date") return "incidentDate";
  if (k === "time") return "incidentTime";
  if (k === "bank" || k === "app") return "fromBankOrApp";
  if (k === "utr" || k === "reference") return "utr";
  if (k.startsWith("upi")) return "upi";
  if (k.startsWith("phone")) return "phone";
  return null;
}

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

  if (!opts.storyExpected) {
    const m = t.match(SET_FIELD_RE);
    if (m) {
      const field = mapVoiceFieldName(m[1]);
      const value = m[2].trim();
      if (field && value) return { type: "set_field", field, value };
    }
  }

  if (opts.storyExpected && t.split(/\s+/).length > MAX_COMMAND_WORDS_BEFORE_STORY) {
    return null;
  }
  for (const [re, cmd] of COMMAND_PATTERNS) {
    if (re.test(t)) return cmd;
  }
  return null;
}
