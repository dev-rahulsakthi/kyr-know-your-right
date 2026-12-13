import { NextRequest, NextResponse } from "next/server";
import { LanguageCode } from "@/lib/types";
import {
  CONFIRMED_BULBUL_V3_SPEAKER_SET,
  SARVAM_BULBUL_V3_SPEAKERS,
} from "@/lib/voices";
import { HttpClientError, outboundFetch } from "@/lib/http";
import { recordCounterEvent } from "@/lib/counters";
import {
  SARVAM_TTS_ENDPOINT,
  SARVAM_TTS_MAX_CHARS,
  SARVAM_TTS_MODEL,
  classifySarvamHttpStatus,
  logSarvamStartupStatus,
  mapToSarvamLanguageCode,
  sanitizeBodyForLog,
} from "@/lib/sarvam";

const SARVAM_TTS_URL = SARVAM_TTS_ENDPOINT;
const MAX_CHARS = SARVAM_TTS_MAX_CHARS;

function splitBySentence(text: string): string[] {
  const cleaned = text
    .replace(/\*\*/g, "")
    .trim();
  if (cleaned.length <= MAX_CHARS) {
    return cleaned ? [cleaned] : [];
  }

  const sentences = cleaned.split(/(?<=[.!?।\n])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > MAX_CHARS) {
      if (current) {
        chunks.push(current.trim());
        current = "";
      }
      for (let i = 0; i < sentence.length; i += MAX_CHARS) {
        chunks.push(sentence.slice(i, i + MAX_CHARS));
      }
      continue;
    }

    if ((current + " " + sentence).trim().length > MAX_CHARS) {
      if (current) chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export async function POST(req: NextRequest) {
  logSarvamStartupStatus();
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    console.error("[sarvam:tts] missing SARVAM_API_KEY");
    return NextResponse.json(
      {
        error: "SARVAM_API_KEY is not configured. Use browser speechSynthesis.",
        reason: "missing_key",
        fallback: true,
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      text?: string;
      target_language_code?: LanguageCode | string;
      speaker?: string;
      pace?: number;
    };

    const text = body.text?.trim() || "";
    const targetLanguageCode = mapToSarvamLanguageCode(body.target_language_code);
    const requestedSpeaker =
      typeof body.speaker === "string" ? body.speaker.trim().toLowerCase() : "";
    const speaker = CONFIRMED_BULBUL_V3_SPEAKER_SET.has(requestedSpeaker)
      ? requestedSpeaker
      : SARVAM_BULBUL_V3_SPEAKERS.female;
    const pace =
      typeof body.pace === "number" && Number.isFinite(body.pace)
        ? Math.min(2.0, Math.max(0.5, body.pace))
        : 1.0;

    if (!text) {
      return NextResponse.json(
        { error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const chunks = splitBySentence(text);
    const audios: string[] = [];

    for (const chunk of chunks) {
      const response = await outboundFetch(SARVAM_TTS_URL, {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: chunk,
          target_language_code: targetLanguageCode,
          model: SARVAM_TTS_MODEL,
          speaker,
          pace,
        }),
        timeoutMs: 20_000,
      });

      if (!response.ok) {
        const errBody = sanitizeBodyForLog(await response.text().catch(() => ""));
        const reason = classifySarvamHttpStatus(response.status);
        console.error(
          `[sarvam:tts] HTTP ${response.status} reason=${reason} lang=${targetLanguageCode} speaker=${speaker} body="${errBody}"`
        );
        const isQuotaOrAuth =
          response.status === 401 ||
          response.status === 402 ||
          response.status === 403 ||
          response.status === 429;
        return NextResponse.json(
          {
            error: isQuotaOrAuth
              ? "Sarvam TTS quota or auth error. Falling back to browser speech."
              : "Text-to-speech service returned an error. Please try again.",
            reason,
            status: response.status,
            fallback: true,
          },
          { status: isQuotaOrAuth || response.status === 400 ? response.status : 502 }
        );
      }

      const data = (await response.json()) as { audios?: unknown };
      if (
        !Array.isArray(data.audios) ||
        data.audios.length === 0 ||
        typeof data.audios[0] !== "string"
      ) {
        console.error("[sarvam:tts] decode_failure: empty or invalid audios array");
        return NextResponse.json(
          {
            error: "Sarvam TTS returned invalid audio data.",
            reason: "decode_failure",
            fallback: true,
          },
          { status: 502 }
        );
      }
      audios.push(...(data.audios as string[]));
    }

    recordCounterEvent("tts_request");
    return NextResponse.json({ audios });
  } catch (err) {
    recordCounterEvent("error_5xx");
    const msg = err instanceof Error ? err.message : String(err);
    const isTimeout = err instanceof Error && (err.name === "AbortError" || /timeout/i.test(msg));
    const reason = isTimeout ? "timeout" : "network";
    console.error(`[sarvam:tts] exception reason=${reason} msg="${msg}"`);
    if (err instanceof HttpClientError) {
      return NextResponse.json(
        {
          error: "Sarvam TTS is temporarily unavailable. Falling back to device speech.",
          reason,
          fallback: true,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Could not generate speech. Please try again.", reason, fallback: true },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
