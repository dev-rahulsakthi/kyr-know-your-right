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
 "incidentDate": "YYYY-MM-DD" or "" if not stated (resolve words like "yesterday" using TODAY given below),
 "incidentTime": "HH:MM" (24h) or "",
 "totalAmount": number in rupees or null,
 "platform": where it happened, e.g. "WhatsApp", "Telegram", "Phone call", "Instagram", or "",
 "transactions": [{"reference": UTR/transaction id or "", "amount": number or null, "date": "YYYY-MM-DD" or "", "fromBank": victim's bank/app or "", "toAccount": receiving UPI id/account or ""}],
 "suspect": {"phones": [], "upiIds": [], "urls": [], "emails": [], "bankAccounts": [], "socialHandles": []},
 "narrativeEnglish": a factual first-person account in simple English (120-220 words) for the portal's description box: what happened, in order, with dates, amounts and identifiers the victim gave,
 "summaryLocal": 2-3 short sentences summarising the incident in the requested reply language
}
Rules: copy phone numbers, UPI ids, account numbers, URLs and transaction ids EXACTLY as the victim wrote them. Never invent or guess any value; use "" / null / [] when unknown.
The narrative is a statement to the police: include ONLY facts the victim actually stated. Do not add anything they did not say, such as whether they shared or did not share an OTP, what they intended, how the fraud technically worked, or what they want as an outcome. If a detail is unknown, leave it out rather than guessing. Do not end with a summary or closing line such as "I did not authorise this transaction" unless the victim said it; end with the last fact they gave. Do not include the victim's own account number, card number, OTP, PIN or password anywhere.`;

const STATUS_SYSTEM = `You explain the status of a cyber crime complaint in India to the victim in very simple words. Information only, not legal advice. In 3-5 short sentences: what the status most likely means, what usually happens next, and one practical step they can take (for example follow up with the police station or cyber cell named in the portal, keep evidence, or call 1930). Never promise that money will be recovered and never predict outcomes. Reply in the requested reply language, plain text, no markdown.`;

interface IntakeBody {
  action: "intake";
  description?: string;
  languageCode?: LanguageCode;
  today?: string;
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
      }
    }
  } catch {
    // AI unavailable: fall back to the regex extraction; the user fills the rest.
  }

  recordCounterEvent(aiUsed ? "chat_turn" : "chat_fallback");
  return NextResponse.json({
    draft,
    aiUsed,
    provider,
    ...safetyFlags(description),
  });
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
  let body: IntakeBody | StatusBody;
  try {
    body = (await req.json()) as IntakeBody | StatusBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body?.action === "intake") return handleIntake(body);
  if (body?.action === "status") return handleStatus(body);
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
