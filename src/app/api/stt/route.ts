import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { LanguageCode } from "../../../lib/types";
import { isSupportedVoiceLanguage } from "../../../lib/voice-language";
import { HttpClientError, outboundFetch } from "../../../lib/http";
import { recordCounterEvent } from "../../../lib/counters";
import {
  getVertexLiveConfig,
} from "../../../lib/vertex-live";
import {
  SARVAM_STT_ENDPOINT,
  SARVAM_STT_MODEL,
  classifySarvamHttpStatus,
  logSarvamStartupStatus,
  mapToSarvamLanguageCode,
  sanitizeBodyForLog,
} from "../../../lib/sarvam";

const SARVAM_STT_URL = SARVAM_STT_ENDPOINT;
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

const DEFAULT_VERTEX_STT_MODEL = "gemini-3-flash-preview";
const DEFAULT_VERTEX_STT_LOCATION = "global";

async function handleVertexStt(req: NextRequest) {
  const { project } = getVertexLiveConfig();
  if (!project) {
    return NextResponse.json(
      {
        error: "GOOGLE_CLOUD_PROJECT is not configured.",
        reason: "missing_project",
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
        { error: "Audio file is required.", reason: "invalid_params" },
        { status: 400 }
      );
    }

    const audioBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const mimeType =
      file.type && file.type.startsWith("audio/") ? file.type : "audio/wav";
    const sttLocation =
      process.env.VERTEX_STT_LOCATION?.trim() || DEFAULT_VERTEX_STT_LOCATION;
    const model =
      process.env.VERTEX_STT_MODEL?.trim() || DEFAULT_VERTEX_STT_MODEL;

    const ai = new GoogleGenAI({
      vertexai: true,
      project,
      location: sttLocation,
    });

    const langHint = isAutoDetect
      ? "Detect the spoken language (choose one of: en-IN, hi-IN, mr-IN, ta-IN, bn-IN, or null if unclear)."
      : `The expected spoken language is ${rawLang}.`;

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Transcribe the spoken audio verbatim in its original script without translating or answering. If there is no clear speech or only silence/noise, return an empty transcript string. ${langHint} Return JSON matching {"transcript": string, "language_code": string | null}.`,
            },
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0,
        maxOutputTokens: 300,
        responseMimeType: "application/json",
      },
    });

    const rawText = (response.text || "").trim();
    let transcript = "";
    let parsedLang: unknown = null;
    try {
      const parsed = JSON.parse(rawText) as {
        transcript?: unknown;
        language_code?: unknown;
      };
      if (typeof parsed.transcript === "string") {
        transcript = parsed.transcript.trim();
      }
      parsedLang = parsed.language_code ?? null;
    } catch {
      transcript = rawText;
    }

    const detectedLanguage =
      isAutoDetect && isSupportedVoiceLanguage(parsedLang) ? parsedLang : null;

    recordCounterEvent("stt_request");
    return NextResponse.json({
      transcript,
      detectedLanguage,
      languageProbability: detectedLanguage ? 0.9 : null,
    });
  } catch (err) {
    recordCounterEvent("error_5xx");
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[vertex:stt] error="${msg}"`);
    return NextResponse.json(
      {
        error: "Vertex AI voice recognition is unavailable. Falling back to typing.",
        fallback: true,
      },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (isWisprFlowEnabled()) {
    return handleWisprFlowStt(req);
  }

  if (process.env.GOOGLE_CLOUD_PROJECT?.trim()) {
    return handleVertexStt(req);
  }

  logSarvamStartupStatus();
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    console.error("[sarvam:stt] missing SARVAM_API_KEY");
    return NextResponse.json(
      {
        error: "SARVAM_API_KEY is not configured. Use browser Web Speech API.",
        reason: "missing_key",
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
    const languageCode = isAutoDetect ? "unknown" : mapToSarvamLanguageCode(rawLang);

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Audio file is required.", reason: "invalid_params" },
        { status: 400 }
      );
    }

    const sarvamForm = new FormData();
    sarvamForm.append("file", file, "recording.wav");
    sarvamForm.append("model", SARVAM_STT_MODEL);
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
      const errBody = sanitizeBodyForLog(await response.text().catch(() => ""));
      const reason = classifySarvamHttpStatus(response.status);
      console.error(
        `[sarvam:stt] HTTP ${response.status} reason=${reason} lang=${languageCode} body="${errBody}"`
      );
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
          reason,
          status: response.status,
          fallback: true,
        },
        { status: isQuotaOrAuth || response.status === 400 ? response.status : 502 }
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
