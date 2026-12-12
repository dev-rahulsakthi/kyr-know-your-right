import { NextRequest, NextResponse } from "next/server";
import { generateAnswer } from "../../../lib/llm";
import { hasEmergencySignal, hasSelfHarmSignal } from "../../../lib/safety";
import { recordCounterEvent } from "../../../lib/counters";
import {
  FRAUD_TYPES,
  MAX_DESCRIPTION_CHARS,
  MAX_STATUS_CHARS,
  extractHeuristicDraft,
  mergeDrafts,
  normalizeAiDraft,
  parseJsonObject,
  redactIdentifiers,
  type CyberCaseDraft,
} from "../../../lib/cyber-fraud";
import type { LanguageCode } from "../../../lib/types";

const VALID_LANGS = new Set<LanguageCode>(["hi-IN", "mr-IN", "ta-IN", "bn-IN", "en-IN"]);

const INTAKE_SYSTEM = `You help victims of cyber crime in India prepare a complaint for the National Cyber Crime Reporting Portal (cybercrime.gov.in). You do NOT file anything and you do NOT give legal advice.
Read the victim's account and reply with ONE JSON object only, no other text, using exactly these keys:
{
 "fraudType": one of ${FRAUD_TYPES.map((t) => `"${t}"`).join(", ")},
 "moneyLost": true or false,
 "incidentDate": "YYYY-MM-DD" or "" if not stated. Resolve relative words in any language using TODAY given below: today / this morning / tonight / आज / आज सकाळी / இன்று / আজ = TODAY; yesterday / last night / कल / काल / நேற்று / গতকাল = TODAY minus 1; day before yesterday / परसों / परवा / முந்தாநாள் / পরশু = TODAY minus 2. If payments were made on several days, use the first day,
 "incidentTime": "HH:MM" (24h) or "",
 "totalAmount": total rupees the victim lost: the SUM of all payments or debits they describe (e.g. "₹10,000 and then ₹38,500" = 48500); a stated overall total wins; null if no money was lost,
 "platform": where it happened, e.g. "WhatsApp", "Telegram", "Phone call", "Instagram", or "",
 "transactions": [{"reference": UTR/transaction id or "", "amount": number or null, "date": "YYYY-MM-DD" or "", "fromBank": victim's bank/app or "", "toAccount": receiving UPI id/account or ""}],
 "suspect": {"phones": [], "upiIds": [], "urls": [], "emails": [], "bankAccounts": [], "socialHandles": []},
 "narrativeEnglish": a factual first-person account in simple English (120-220 words) for the portal's description box: what happened, in order, with dates, amounts and identifiers the victim gave,
 "summaryLocal": 2-3 short sentences summarising the incident in the requested reply language
}
fraudType meanings (pick the one that best describes HOW the victim was tricked, not how the money moved):
- impersonation: someone pretended to be a bank, police, CBI, customs, courier, company or customer care (including fake KYC / "your account will be blocked" calls), even if the money then went by UPI or card
- upi: a UPI trick with no impersonation, e.g. scanning a QR code or approving a "collect request" to receive money, or a stranger's "sent by mistake, please refund"
- card_banking: a card, net-banking or account debit the victim did not make or approve, with no other story
- investment: trading, stocks, crypto or "high returns" schemes
- job_task: paid tasks, part-time jobs, registration or "prepaid task" fees
- loan_app: instant-loan apps, harassment or threats over a loan
- shopping: paid for goods or services that never came, fake sellers or buyers
- sextortion: threats to share intimate photos or video
- account_hacked: a social media, email or bank account taken over
- other: anything else
Rules: copy phone numbers, UPI ids, account numbers, URLs and transaction ids EXACTLY as the victim wrote them. Never invent or guess any value; use "" / null / [] when unknown.
The narrative is a statement to the police: include ONLY facts the victim actually stated. Do not add anything they did not say, such as whether they shared or did not share an OTP, what they intended, how the fraud technically worked, or what they want as an outcome. If a detail is unknown, leave it out rather than guessing. Do not end with a summary or closing line such as "I did not authorise this transaction" unless the victim said it; end with the last fact they gave. Do not include the victim's own account number, card number, OTP, PIN or password anywhere.`;

const STATUS_SYSTEM = `You explain the status of a cyber crime complaint in India to the victim in very simple words. Information only, not legal advice. In 3-5 short sentences: what the status most likely means, what usually happens next, and one practical step they can take (for example follow up with the police station or cyber cell named in the portal, keep evidence, or call 1930). Never promise that money will be recovered and never predict outcomes. Reply in the requested reply language, plain text, no markdown.`;

const SCREENSHOT_SYSTEM = `You read a screenshot that a cyber fraud victim in India uploaded: usually a bank SMS, a UPI app payment screen, a bank statement, or a chat with the scammer.
Copy out ONLY the text that is visible and relevant to the fraud, one item per line, exactly as written (do not translate, correct or reformat numbers and ids):
- transaction / UTR / reference numbers, amounts, dates and times
- the receiving UPI id, name, account number or phone number
- the app or bank name, and the scammer's phone numbers, links, usernames or messages
Privacy: write the victim's OWN account or card number as only its last 4 digits (e.g. "XXXX1234"); never copy an available balance, OTP, PIN or password.
Do not explain, guess, summarise or add anything that is not visible. If the text is unreadable or nothing relevant is visible, reply with exactly: NONE`;

/** ~5 MB image as base64; the client downsizes before upload, so this is a guard. */
const MAX_SCREENSHOT_BASE64_LEN = 7_500_000;
const SCREENSHOT_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_SCREENSHOT_TEXT_CHARS = 1500;

interface IntakeBody {
  action: "intake";
  description?: string;
  languageCode?: LanguageCode;
  today?: string;
}

interface ScreenshotBody {
  action: "screenshot";
  imageBase64?: string;
  mimeType?: string;
  languageCode?: LanguageCode;
}

/** Funnel events the browser may report. Counts only; no content is accepted. */
const CLIENT_EVENTS = {
  partner_visit: "cyber_partner_visit",
  voice_guide: "cyber_voice_guide",
  portal_copy: "cyber_portal_copy",
  letter_copy: "cyber_letter_copy",
  share: "cyber_share",
  tracker_add: "cyber_tracker_add",
} as const;

interface EventBody {
  action: "event";
  event?: string;
}

interface StatusBody {
  action: "status";
  statusText?: string;
  fraudType?: string;
  languageCode?: LanguageCode;
}

function safetyFlags(text: string) {
  return {
    selfHarm: hasSelfHarmSignal(text),
    emergency: hasEmergencySignal(text),
  };
}

async function handleIntake(body: IntakeBody) {
  const description = (body.description || "").trim();
  const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
    ? (body.languageCode as LanguageCode)
    : "en-IN";
  if (!description) {
    return NextResponse.json({ error: "Please describe what happened." }, { status: 400 });
  }
  if (description.length > MAX_DESCRIPTION_CHARS) {
    return NextResponse.json(
      { error: `Please keep the description under ${MAX_DESCRIPTION_CHARS} characters.` },
      { status: 400 }
    );
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || "")
    ? (body.today as string)
    : new Date().toISOString().slice(0, 10);

  const heuristic = extractHeuristicDraft(description);
  let draft: CyberCaseDraft = heuristic;
  let aiUsed = false;
  let provider: string | null = null;
  let usage: { model: string; inputTokens: number; outputTokens: number } | null = null;

  try {
    const result = await generateAnswer({
      system: INTAKE_SYSTEM,
      context: `TODAY: ${today}`,
      question: `Victim's account:\n"""\n${description}\n"""`,
      lang,
      topic: "police_fir",
      maxOutputTokens: 1400,
    });
    if (result.provider !== "local") {
      const parsed = parseJsonObject(result.text);
      if (parsed) {
        draft = mergeDrafts(normalizeAiDraft(parsed), heuristic, description);
        aiUsed = true;
        provider = result.provider;
        usage = result.usage ?? null;
      }
    }
  } catch {
    // AI unavailable: fall back to the regex extraction; the user fills the rest.
  }

  recordCounterEvent("cyber_intake");
  if (!aiUsed) recordCounterEvent("ai_fallback");
  return NextResponse.json({
    draft,
    aiUsed,
    provider,
    // Token counts only (no content), for cost measurement.
    usage,
    ...safetyFlags(description),
  });
}

async function handleScreenshot(body: ScreenshotBody) {
  const data = body.imageBase64 || "";
  const mimeType = body.mimeType || "";
  const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
    ? (body.languageCode as LanguageCode)
    : "en-IN";
  if (!data || !SCREENSHOT_TYPES.has(mimeType) || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 200))) {
    return NextResponse.json({ error: "UNSUPPORTED_IMAGE" }, { status: 400 });
  }
  if (data.length > MAX_SCREENSHOT_BASE64_LEN) {
    return NextResponse.json({ error: "IMAGE_TOO_LARGE" }, { status: 413 });
  }
  recordCounterEvent("cyber_screenshot");
  // Nothing is stored: the image is passed to the AI provider once and dropped.
  const result = await generateAnswer({
    system: SCREENSHOT_SYSTEM,
    context: "",
    question: "Copy out the fraud-related text visible in this screenshot.",
    lang,
    topic: "police_fir",
    attachment: { name: "screenshot", mimeType, dataBase64: data },
    maxOutputTokens: 700,
  });
  if (result.provider === "local") {
    return NextResponse.json({ text: null, reason: "AI_UNAVAILABLE" });
  }
  const text = result.text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```[a-z]*\n?|```/gi, "")
    .trim()
    .slice(0, MAX_SCREENSHOT_TEXT_CHARS);
  if (!text || /^NONE\.?$/i.test(text)) {
    return NextResponse.json({ text: null, reason: "NOTHING_FOUND" });
  }
  return NextResponse.json({ text });
}

async function handleStatus(body: StatusBody) {
  const statusText = (body.statusText || "").trim();
  const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
    ? (body.languageCode as LanguageCode)
    : "en-IN";
  if (!statusText) {
    return NextResponse.json({ error: "Please paste the status text." }, { status: 400 });
  }
  if (statusText.length > MAX_STATUS_CHARS) {
    return NextResponse.json(
      { error: `Please keep the status under ${MAX_STATUS_CHARS} characters.` },
      { status: 400 }
    );
  }
  const fraudType = FRAUD_TYPES.includes(body.fraudType as (typeof FRAUD_TYPES)[number])
    ? body.fraudType
    : "other";

  try {
    const result = await generateAnswer({
      system: STATUS_SYSTEM,
      context: `Complaint type: ${fraudType}`,
      // Acknowledgement numbers, phones, UPI ids and account numbers are removed first.
      question: `Status shown to the victim:\n"""\n${redactIdentifiers(statusText)}\n"""`,
      lang,
      topic: "police_fir",
    });
    if (result.provider === "local") {
      return NextResponse.json({ explanation: null, aiUsed: false });
    }
    recordCounterEvent("chat_turn");
    return NextResponse.json({
      explanation: result.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim(),
      aiUsed: true,
    });
  } catch {
    return NextResponse.json({ explanation: null, aiUsed: false });
  }
}

export async function POST(req: NextRequest) {
  let body: IntakeBody | StatusBody | ScreenshotBody | EventBody;
  try {
    body = (await req.json()) as IntakeBody | StatusBody | ScreenshotBody | EventBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body?.action === "intake") return handleIntake(body);
  if (body?.action === "status") return handleStatus(body);
  if (body?.action === "screenshot") return handleScreenshot(body);
  if (body?.action === "event") {
    const key = CLIENT_EVENTS[body.event as keyof typeof CLIENT_EVENTS];
    if (!key) return NextResponse.json({ error: "Unknown event." }, { status: 400 });
    recordCounterEvent(key);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
