import { NextRequest, NextResponse } from "next/server";
import { LanguageCode } from "../../../lib/types";
import { isSupportedVoiceLanguage } from "../../../lib/voice-language";
import { HttpClientError, outboundFetch } from "../../../lib/http";
import { recordCounterEvent } from "../../../lib/counters";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
const DEFAULT_WISPR_FLOW_STT_URL =
  "https://platform-api.wisprflow.ai/api/v1/dash/api";

const ISO_639_1_TO_KYR: Record<string, LanguageCode> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
  ta: "ta-IN",
  bn: "bn-IN",
};

function isWisprFlowEnabled(): boolean {
  return process.env.WISPR_FLOW_ENABLED?.trim().toLowerCase() === "true";
}

function toWisprLanguageArray(rawLang: string): string[] | undefined {
  if (!rawLang || rawLang === "unknown" || rawLang === "auto") {
    return undefined;
  }
  const iso = rawLang.split("-")[0]?.trim().toLowerCase();
  return iso ? [iso] : undefined;
}

function mapWisprDetectedLanguage(raw: unknown): LanguageCode | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (isSupportedVoiceLanguage(trimmed)) return trimmed;
  const base = trimmed.split("-")[0]?.toLowerCase() || "";
  return ISO_639_1_TO_KYR[base] ?? null;
}

async function handleWisprFlowStt(req: NextRequest) {
  const apiKey = process.env.WISPR_FLOW_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "WISPR_FLOW_API_KEY is not configured. Use browser Web Speech API.",
        fallback: true,
      },
      { status: 503 }
    );
  }

  try {
    const incomingForm = await req.formData();
    const file = incomingForm.get("file");
    const rawLang = (
      (incomingForm.get("language_code") as string) || "en-IN"
    ).trim();
    const isAutoDetect = rawLang === "unknown" || rawLang === "auto";

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Audio file is required." },
        { status: 400 }
      );
    }

    const audioBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const wisprUrl =
      process.env.WISPR_FLOW_API_URL?.trim() || DEFAULT_WISPR_FLOW_STT_URL;
    const language = toWisprLanguageArray(rawLang);
    const payload: Record<string, unknown> = { audio: audioBase64 };
    if (language) {
      payload.language = language;
    }

    const response = await outboundFetch(wisprUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      timeoutMs: 20_000,
    });

    if (!response.ok) {
      const isQuotaOrAuth =
        response.status === 401 ||
        response.status === 402 ||
        response.status === 403 ||
        response.status === 429;
      return NextResponse.json(
        {
          error: isQuotaOrAuth
            ? "Wispr Flow quota or auth error. Falling back to browser speech."
            : "Speech-to-text service returned an error. Please try again.",
          fallback: isQuotaOrAuth,
        },
        { status: isQuotaOrAuth ? response.status : 502 }
      );
    }

    const data = (await response.json()) as {
      text?: string;
      transcript?: string;
      detected_language?: string | null;
    };
    const transcript = (data.text || data.transcript || "").trim();
    const detectedLanguage = isAutoDetect
      ? mapWisprDetectedLanguage(data.detected_language)
      : null;

    recordCounterEvent("stt_request");
    return NextResponse.json({
      transcript,
      detectedLanguage,
      languageProbability: null,
    });
  } catch (err) {
    recordCounterEvent("error_5xx");
    if (err instanceof HttpClientError) {
      return NextResponse.json(
        {
          error:
            "Wispr Flow voice recognition is unavailable. Falling back to typing.",
          fallback: true,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Could not process audio. Please try again." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (isWisprFlowEnabled()) {
    return handleWisprFlowStt(req);
  }

  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "SARVAM_API_KEY is not configured. Use browser Web Speech API.",
        fallback: true,
      },
      { status: 503 }
    );
  }

  try {
    const incomingForm = await req.formData();
    const file = incomingForm.get("file");
    const rawLang = ((incomingForm.get("language_code") as string) || "en-IN").trim();
    const isAutoDetect = rawLang === "unknown" || rawLang === "auto";
    const languageCode = isAutoDetect ? "unknown" : rawLang;

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Audio file is required." },
        { status: 400 }
      );
    }

    const sarvamForm = new FormData();
    sarvamForm.append("file", file, "recording.wav");
    sarvamForm.append("model", "saaras:v3");
    sarvamForm.append("mode", "transcribe");
    sarvamForm.append("language_code", languageCode);

    const response = await outboundFetch(SARVAM_STT_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: sarvamForm,
      timeoutMs: 20_000,
    });

    if (!response.ok) {
      const isQuotaOrAuth =
        response.status === 401 ||
        response.status === 402 ||
        response.status === 403 ||
        response.status === 429;
      return NextResponse.json(
        {
          error: isQuotaOrAuth
            ? "Sarvam voice quota or auth error. Falling back to browser speech."
            : "Speech-to-text service returned an error. Please try again.",
          fallback: isQuotaOrAuth,
        },
        { status: isQuotaOrAuth ? response.status : 502 }
      );
    }

    const data = (await response.json()) as {
      transcript?: string;
      language_code?: string | null;
      language_probability?: number | null;
    };
    const transcript = (data.transcript || "").trim();
    const detectedLanguage =
      isAutoDetect && isSupportedVoiceLanguage(data.language_code)
        ? data.language_code
        : null;
    const languageProbability =
      isAutoDetect &&
      typeof data.language_probability === "number" &&
      Number.isFinite(data.language_probability)
        ? data.language_probability
        : null;

    recordCounterEvent("stt_request");
    return NextResponse.json({
      transcript,
      detectedLanguage,
      languageProbability,
    });
  } catch (err) {
    recordCounterEvent("error_5xx");
    if (err instanceof HttpClientError) {
      return NextResponse.json(
        {
          error: "Sarvam voice recognition is unavailable. Falling back to typing.",
          fallback: true,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Could not process audio. Please try again." },
      { status: 500 }
    );
  }
}
