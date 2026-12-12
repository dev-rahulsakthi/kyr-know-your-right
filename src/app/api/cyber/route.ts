import { NextRequest, NextResponse } from "next/server";
import { FRAUD_TYPES, type CyberCaseDraft } from "@/features/cyber/types";
import { recordCounterEvent } from "@/lib/counters";
import { redactIdentifiers } from "@/lib/cyber/builders";
import {
  MAX_DESCRIPTION_CHARS,
  MAX_STATUS_CHARS,
  extractHeuristicDraft,
  mergeDrafts,
  parseJsonObject,
} from "@/lib/cyber/extract";
import { generateAnswer } from "@/lib/llm";
import { hasEmergencySignal, hasSelfHarmSignal } from "@/lib/safety";
import { detectSensitiveCredential, maskAccountLast4 } from "@/lib/spoken-numbers";
import type { LanguageCode } from "@/lib/types";

const VALID_LANGS = new Set<LanguageCode>(["hi-IN", "mr-IN", "ta-IN", "bn-IN", "en-IN"]);
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60_000;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string, now = Date.now()): boolean {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const list = (rateBuckets.get(clientKey) || []).filter((ts) => ts > cutoff);
  if (list.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(clientKey, list);
    return true;
  }
  list.push(now);
  rateBuckets.set(clientKey, list);
  return false;
}

const INTAKE_SYSTEM = `You help victims of cyber fraud in India prepare information for the National Cyber Crime Reporting Portal (cybercrime.gov.in). You do NOT file anything and do NOT give legal advice.
Reply with ONE JSON object only, no other text, using these keys:
{
 "fraudType": one of ${FRAUD_TYPES.map((t) => `"${t}"`).join(", ")},
 "moneyLost": true or false,
 "incidentDate": "YYYY-MM-DD" or "",
 "incidentTime": "HH:MM" (24h) or "",
 "totalAmountInr": number or null,
 "transactions": [{"amountInr": number or null, "dateTime": "", "mode": "upi"|"imps"|"neft"|"rtgs"|"card"|"netbanking"|"wallet"|"cash"|"other", "utr": "", "fromBankOrApp": "", "fromAccountLast4": "", "toAccountOrUpiId": "", "toBank": ""}],
 "suspect": {"phones": [], "upiIds": [], "bankAccounts": [], "websites": [], "emails": [], "socialProfiles": [], "appNames": [], "names": []},
 "narrative": "chronological first-person account in the requested language using ONLY facts stated",
 "summaryLocal": "2-3 short sentences suitable for reading aloud in the requested language"
}
Rules: extract ONLY what is stated; never guess or invent any identifier; leave unknown fields "" or null or []; do not include OTP, PIN, password, CVV or full card/account numbers.`;

const SCREENSHOT_SYSTEM = `You read a screenshot uploaded by a cyber fraud victim in India (bank SMS, UPI receipt, or chat).
Copy ONLY visible fraud-relevant details, one per line: UTR/reference numbers, amounts, dates/times, receiving UPI id/account, bank/app name, scammer phone/URL.
Mask the victim's own account/card number to last 4 digits (XXXX1234). Never copy OTP, PIN, password or balance. If unreadable, reply NONE.`;

const STATUS_SYSTEM = `Explain the cyber complaint status in India in simple words (information only, no legal advice, no outcome promises). Reply in 3-5 short sentences in the requested language.`;

const CLIENT_EVENTS = {
  cyber_visit: "cyber_visit",
  story_submitted: "cyber_story_submitted",
  voice_started: "cyber_voice_started",
  voice_completed: "cyber_voice_completed",
  details_ready: "cyber_details_ready",
  portal_copied: "cyber_portal_copied",
  bank_letter_copied: "cyber_bank_letter_copied",
  call_tapped: "cyber_call_tapped",
  reminder_downloaded: "cyber_reminder_downloaded",
} as const;

export async function POST(req: NextRequest) {
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (isRateLimited(clientIp)) {
    return NextResponse.json({ error: "Too many requests. Please wait." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const action = body.action;
  if (action === "event") {
    const key = CLIENT_EVENTS[body.event as keyof typeof CLIENT_EVENTS];
    if (key) recordCounterEvent(key);
    return NextResponse.json({ ok: true });
  }

  if (action === "intake") {
    const rawDesc = typeof body.description === "string" ? body.description.trim() : "";
    if (!rawDesc) {
      return NextResponse.json({ error: "Please describe what happened." }, { status: 400 });
    }
    if (rawDesc.length > MAX_DESCRIPTION_CHARS) {
      return NextResponse.json(
        { error: `Please keep the description under ${MAX_DESCRIPTION_CHARS} characters.` },
        { status: 400 }
      );
    }

    const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
      ? (body.languageCode as LanguageCode)
      : "en-IN";
    const todayStr =
      typeof body.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
        ? body.today
        : new Date().toISOString().slice(0, 10);
    const todayDate = new Date(`${todayStr}T12:00:00Z`);
    const privateMode = body.privateMode === true;

    const cred = detectSensitiveCredential(rawDesc);
    const sanitized = cred.sanitized.trim();
    const heuristic = extractHeuristicDraft(sanitized, {
      today: todayDate,
      languageCode: lang,
    });

    let draft: CyberCaseDraft = heuristic;
    let aiUsed = false;

    if (!privateMode) {
      try {
        const result = await generateAnswer({
          system: INTAKE_SYSTEM,
          context: `TODAY: ${todayStr}`,
          question: `Victim's account:\n"""\n${sanitized}\n"""`,
          lang,
          topic: "police_fir",
        });
        if (result.provider !== "local") {
          const parsed = parseJsonObject(result.text);
          if (parsed) {
            draft = mergeDrafts(parsed, heuristic, sanitized, todayDate);
            aiUsed = true;
          }
        }
      } catch {
        // Fall back to deterministic Stage A draft
      }
    }

    recordCounterEvent("cyber_story_submitted");
    if (!aiUsed && !privateMode) recordCounterEvent("ai_fallback");

    return NextResponse.json({
      draft,
      aiUsed,
      emergency: hasEmergencySignal(sanitized),
      selfHarm: hasSelfHarmSignal(sanitized),
      credentialWarning: cred.detected,
    });
  }

  if (action === "screenshot") {
    const data = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
      ? (body.languageCode as LanguageCode)
      : "en-IN";
    if (
      !data ||
      !["image/png", "image/jpeg", "image/webp"].includes(mimeType) ||
      data.length > 7_500_000
    ) {
      return NextResponse.json({ error: "UNSUPPORTED_IMAGE" }, { status: 400 });
    }
    try {
      const result = await generateAnswer({
        system: SCREENSHOT_SYSTEM,
        context: "",
        question: "Copy out the fraud-related text visible in this screenshot.",
        lang,
        topic: "police_fir",
        attachment: { name: "screenshot", mimeType, dataBase64: data },
      });
      if (result.provider === "local") {
        return NextResponse.json({ text: null, reason: "AI_UNAVAILABLE" });
      }
      const clean = detectSensitiveCredential(
        result.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim()
      ).sanitized.replace(/\b(\d{9,18})\b/g, (m) => maskAccountLast4(m));
      if (!clean || /^NONE\.?$/i.test(clean)) {
        return NextResponse.json({ text: null, reason: "NOTHING_FOUND" });
      }
      return NextResponse.json({ text: clean.slice(0, 1500) });
    } catch {
      return NextResponse.json({ text: null, reason: "AI_UNAVAILABLE" });
    }
  }

  if (action === "status") {
    const statusText = typeof body.statusText === "string" ? body.statusText.trim() : "";
    if (!statusText || statusText.length > MAX_STATUS_CHARS) {
      return NextResponse.json({ error: "Invalid status text." }, { status: 400 });
    }
    const lang: LanguageCode = VALID_LANGS.has(body.languageCode as LanguageCode)
      ? (body.languageCode as LanguageCode)
      : "en-IN";
    try {
      const result = await generateAnswer({
        system: STATUS_SYSTEM,
        context: `Fraud type: ${typeof body.fraudType === "string" ? body.fraudType : "other"}`,
        question: `Status:\n"""\n${redactIdentifiers(statusText)}\n"""`,
        lang,
        topic: "police_fir",
      });
      if (result.provider === "local") {
        return NextResponse.json({ explanation: null, aiUsed: false });
      }
      return NextResponse.json({
        explanation: result.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim(),
        aiUsed: true,
      });
    } catch {
      return NextResponse.json({ explanation: null, aiUsed: false });
    }
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
