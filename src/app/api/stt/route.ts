import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { recordCounterEvent } from "../../../lib/counters";
import type { LanguageCode } from "../../../lib/types";
import { getVertexLiveConfig } from "../../../lib/vertex-live";
import { isSupportedVoiceLanguage } from "../../../lib/voice-language";

const STT_PROVIDER_TIMEOUT_MS = 20_000;
const DEFAULT_VERTEX_STT_MODEL = "gemini-3-flash-preview";
const DEFAULT_VERTEX_STT_LOCATION = "global";

function sttFailure(reason: string, status: number) {
  return NextResponse.json({
    error: "Voice recognition is unavailable. Please try again.",
    reason,
    fallback: true,
  }, { status });
}

function providerError(error: unknown, signal?: AbortSignal) {
  recordCounterEvent("error_5xx");
  if (signal?.aborted) return sttFailure("timeout", 504);
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status >= 400 && status <= 599) {
    if (status === 402 || status === 429) return sttFailure("rate_limited", status);
    if (status === 401 || status === 403) return sttFailure("auth", status);
    return sttFailure(status === 408 || status === 504 ? "timeout" : "http-error", status);
  }
  return sttFailure("provider-error", 502);
}

function sttSuccess(
  transcript: string,
  detectedLanguage: LanguageCode | null,
  languageProbability: number | null
) {
  if (!transcript) return sttFailure("empty", 422);
  recordCounterEvent("stt_request");
  return NextResponse.json({ transcript, detectedLanguage, languageProbability }, {
    headers: { "x-kyr-stt-provider": "vertex" },
  });
}

async function handleVertexStt(file: Blob, rawLang: string) {
  const { project } = getVertexLiveConfig();
  if (!project) return sttFailure("missing_configuration", 503);

  const isAutoDetect = rawLang === "unknown" || rawLang === "auto";
  const signal = AbortSignal.timeout(STT_PROVIDER_TIMEOUT_MS);
  try {
    const audioBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const mimeType =
      file.type && file.type.startsWith("audio/") ? file.type : "audio/wav";
    const sttLocation =
      process.env.VERTEX_STT_LOCATION?.trim() || DEFAULT_VERTEX_STT_LOCATION;
    const model =
      process.env.VERTEX_STT_MODEL?.trim() || DEFAULT_VERTEX_STT_MODEL;

    const ai = new GoogleGenAI({ vertexai: true, project, location: sttLocation });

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
        abortSignal: signal,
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
      if (rawText) return sttFailure("invalid-response", 502);
    }

    const detectedLanguage =
      isAutoDetect && isSupportedVoiceLanguage(parsedLang) ? parsedLang : null;

    return sttSuccess(transcript, detectedLanguage, detectedLanguage ? 0.9 : null);
  } catch (error) {
    return providerError(error, signal);
  }
}

export async function POST(req: NextRequest) {
  const rawTurnId = req.headers.get("x-kyr-voice-turn");
  const turnId = rawTurnId && /^[a-z0-9-]{1,64}$/i.test(rawTurnId) ? rawTurnId : null;
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return sttFailure("invalid_params", 400);
  }
  const file = form.get("file");
  const language = form.get("language_code");
  const rawLang = typeof language === "string" ? language.trim() || "en-IN" : "en-IN";
  if (!(file instanceof Blob) || !file.size) return sttFailure("invalid_params", 400);

  const response = await handleVertexStt(file, rawLang);
  if (!response.ok) {
    const { reason } = await response.clone().json();
    console.warn("[voice-turn]", {
      turnId, event: "sttFailure", provider: "vertex", status: response.status, reason,
    });
  }
  return response;
}
