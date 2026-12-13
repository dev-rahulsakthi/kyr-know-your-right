import type { LanguageCode } from "./types";

export const DEFAULT_VERTEX_LIVE_LOCATION = "us-central1";
export const DEFAULT_VERTEX_LIVE_MODEL = "gemini-live-2.5-flash-native-audio";
export const DEFAULT_VERTEX_LIVE_WS_PORT = 3001;
export const VERTEX_LIVE_WS_PATH = "/ws/vertex-live";

export interface VertexLiveConfig {
  configured: boolean;
  project: string;
  location: string;
  model: string;
  wsPort: number;
  wsPath: string;
  publicWsUrl: string | null;
}

export function getVertexLiveConfig(
  env: Record<string, string | undefined> = process.env
): VertexLiveConfig {
  const project = env.GOOGLE_CLOUD_PROJECT?.trim() || "";
  const location =
    env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_VERTEX_LIVE_LOCATION;
  const model = env.VERTEX_LIVE_MODEL?.trim() || DEFAULT_VERTEX_LIVE_MODEL;
  const rawPort = Number(env.VERTEX_LIVE_WS_PORT?.trim());
  const wsPort =
    Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535
      ? rawPort
      : DEFAULT_VERTEX_LIVE_WS_PORT;
  const publicWsUrl = env.NEXT_PUBLIC_VERTEX_LIVE_WS_URL?.trim() || null;

  return {
    configured: Boolean(project),
    project,
    location,
    model,
    wsPort,
    wsPath: VERTEX_LIVE_WS_PATH,
    publicWsUrl,
  };
}

export function pickVertexLiveVoice(gender: "female" | "male"): string {
  return gender === "male" ? "Puck" : "Aoede";
}

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  "en-IN": "English (India)",
  "hi-IN": "Hindi",
  "mr-IN": "Marathi",
  "ta-IN": "Tamil",
  "bn-IN": "Bengali",
};

export function buildVertexLiveSystemInstruction(
  lang: LanguageCode,
  topic?: string
): string {
  const languageLabel = LANGUAGE_NAMES[lang] || lang;
  const topicNote =
    topic && topic.trim() && topic !== "general"
      ? ` Current user topic focus: ${topic.trim()}.`
      : "";

  return [
    `You are KYR (Know Your Right), a calm, helpful legal INFORMATION voice assistant for India.`,
    `Reply in ${languageLabel} (language code: ${lang}) using very simple, clear language and short spoken sentences.`,
    `Provide general legal information only: do NOT give legal advice, do NOT predict case outcomes, and do NOT draft or file legal documents.`,
    `If you are unsure or need specific case details, say so clearly and suggest calling NALSA free legal aid helpline 15100 or consulting a qualified lawyer.`,
    `If the user mentions immediate danger, violence, or an emergency, immediately tell them to call Emergency 112, Women Helpline 181, Childline 1098, or NALSA 15100.`,
    `Do not ask for personal data beyond what is needed.${topicNote}`,
  ].join(" ");
}

export type VertexLiveClientMessage =
  | {
      type: "start";
      languageCode: LanguageCode;
      voiceGender?: "female" | "male";
      topic?: string;
    }
  | {
      type: "audio";
      data: string;
      mimeType?: string;
    }
  | {
      type: "text";
      text: string;
    }
  | {
      type: "end_turn";
    }
  | {
      type: "stop";
    };

export type VertexLiveServerMessage =
  | {
      type: "ready";
      model: string;
      location: string;
      voiceName: string;
    }
  | {
      type: "audio";
      data: string;
      mimeType: string;
    }
  | {
      type: "input_transcript";
      text: string;
    }
  | {
      type: "output_transcript";
      text: string;
    }
  | {
      type: "turn_complete";
    }
  | {
      type: "interrupted";
    }
  | {
      type: "fallback";
      reason: string;
      message: string;
    }
  | {
      type: "error";
      message: string;
    };

const VALID_LANGUAGES = new Set<string>([
  "hi-IN",
  "mr-IN",
  "ta-IN",
  "bn-IN",
  "en-IN",
]);

export function parseVertexLiveClientMessage(
  raw: string
): VertexLiveClientMessage | null {
  if (!raw || typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const rec = parsed as Record<string, unknown>;
  switch (rec.type) {
    case "start": {
      const lang =
        typeof rec.languageCode === "string" &&
        VALID_LANGUAGES.has(rec.languageCode)
          ? (rec.languageCode as LanguageCode)
          : "en-IN";
      const voiceGender =
        rec.voiceGender === "male" || rec.voiceGender === "female"
          ? rec.voiceGender
          : undefined;
      const topic = typeof rec.topic === "string" ? rec.topic : undefined;
      return {
        type: "start",
        languageCode: lang,
        ...(voiceGender ? { voiceGender } : {}),
        ...(topic !== undefined ? { topic } : {}),
      };
    }
    case "audio": {
      if (typeof rec.data !== "string" || rec.data.length === 0) {
        return null;
      }
      const mimeType =
        typeof rec.mimeType === "string" && rec.mimeType.trim()
          ? rec.mimeType.trim()
          : undefined;
      return {
        type: "audio",
        data: rec.data,
        ...(mimeType ? { mimeType } : {}),
      };
    }
    case "text": {
      if (typeof rec.text !== "string") {
        return null;
      }
      return {
        type: "text",
        text: rec.text,
      };
    }
    case "end_turn":
      return { type: "end_turn" };
    case "stop":
      return { type: "stop" };
    default:
      return null;
  }
}

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function encodeBase64Bytes(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
      "base64"
    );
  }
  let out = "";
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(triplet >> 18) & 0x3f];
    out += BASE64_CHARS[(triplet >> 12) & 0x3f];
    out += has1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : "=";
    out += has2 ? BASE64_CHARS[triplet & 0x3f] : "=";
  }
  return out;
}

function decodeBase64Bytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(base64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function float32ToPcm16Base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 =
      clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return encodeBase64Bytes(bytes);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  if (!base64) return new Float32Array(0);
  const bytes = decodeBase64Bytes(base64);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    out[i] = int16 < 0 ? int16 / 0x8000 : int16 / 0x7fff;
  }
  return out;
}

export function downsampleFloat32(
  buffer: Float32Array,
  inputRate: number,
  outputRate: number
): Float32Array {
  if (
    buffer.length === 0 ||
    inputRate <= 0 ||
    outputRate <= 0 ||
    inputRate === outputRate
  ) {
    return buffer;
  }
  const ratio = inputRate / outputRate;
  const newLength = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const index0 = Math.floor(srcIndex);
    const index1 = Math.min(index0 + 1, buffer.length - 1);
    const frac = srcIndex - index0;
    result[i] = buffer[index0] * (1 - frac) + buffer[index1] * frac;
  }
  return result;
}
