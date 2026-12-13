import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { LanguageCode } from "../../../lib/types";
import { recordCounterEvent } from "../../../lib/counters";
import { getVertexLiveConfig, pickVertexLiveVoice } from "../../../lib/vertex-live";

const DEFAULT_VERTEX_TTS_MODEL = "gemini-2.5-flash-preview-tts";
const DEFAULT_VERTEX_TTS_LOCATION = "global";

function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24_000): string {
  const pcmBytes = Buffer.from(pcmBase64, "base64");
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBytes.length, 40);
  return Buffer.concat([header, pcmBytes]).toString("base64");
}

function parsePcmSampleRate(mimeType: string | undefined): number {
  const match = mimeType?.match(/rate=(\d+)/i);
  const parsed = match ? Number(match[1]) : NaN;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000
    ? parsed
    : 24_000;
}

export async function POST(req: NextRequest) {
  const { project } = getVertexLiveConfig();
  if (!project) {
    return NextResponse.json(
      {
        error: "GOOGLE_CLOUD_PROJECT is not configured.",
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
    };

    const text = body.text?.trim() || "";
    if (!text) {
      return NextResponse.json(
        { error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const requestedSpeaker =
      typeof body.speaker === "string" ? body.speaker.trim().toLowerCase() : "";
    const gender =
      requestedSpeaker === "shubh" || requestedSpeaker === "male"
        ? "male"
        : "female";
    const voiceName = pickVertexLiveVoice(gender);
    const ttsLocation =
      process.env.VERTEX_TTS_LOCATION?.trim() || DEFAULT_VERTEX_TTS_LOCATION;
    const model =
      process.env.VERTEX_TTS_MODEL?.trim() || DEFAULT_VERTEX_TTS_MODEL;

    const ai = new GoogleGenAI({
      vertexai: true,
      project,
      location: ttsLocation,
    });

    const chunks = splitBySentence(text);
    const audios: string[] = [];

    for (const chunk of chunks) {
      const response = await ai.models.generateContent({
        model,
        contents: `Read the following text aloud clearly and naturally without adding any extra words:\n${chunk}`,
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p) =>
        p.inlineData?.mimeType?.startsWith("audio/")
      );
      const inlineData = audioPart?.inlineData;
      if (!inlineData?.data) {
        return NextResponse.json(
          {
            error: "Vertex AI TTS returned invalid audio data.",
            reason: "decode_failure",
            fallback: true,
          },
          { status: 502 }
        );
      }

      const sampleRate = parsePcmSampleRate(inlineData.mimeType);
      audios.push(pcm16ToWavBase64(inlineData.data, sampleRate));
    }

    recordCounterEvent("tts_request");
    return NextResponse.json({ audios });
  } catch (err) {
    recordCounterEvent("error_5xx");
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[vertex:tts] error="${msg}"`);
    return NextResponse.json(
      {
        error: "Vertex AI TTS is temporarily unavailable. Falling back to device speech.",
        reason: "network",
        fallback: true,
      },
      { status: 502 }
    );
  }
}

const MAX_CHARS = 2500;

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
