export type SarvamFailureReason =
  | "missing_key"
  | "auth"
  | "invalid_params"
  | "rate_limited"
  | "timeout"
  | "network"
  | "decode_failure"
  | "unknown";

export const SARVAM_TTS_ENDPOINT = "https://api.sarvam.ai/text-to-speech";
export const SARVAM_STT_ENDPOINT = "https://api.sarvam.ai/speech-to-text";
export const SARVAM_TTS_MODEL = "bulbul:v3";
export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_TTS_MAX_CHARS = 2500;

export const SARVAM_SUPPORTED_LANGUAGES = new Set<string>([
  "en-IN",
  "hi-IN",
  "kn-IN",
  "ta-IN",
  "te-IN",
  "mr-IN",
  "bn-IN",
  "as-IN",
  "gu-IN",
  "ml-IN",
  "od-IN",
  "pa-IN",
]);

let startupLogged = false;

export function logSarvamStartupStatus(): boolean {
  const present = Boolean(process.env.SARVAM_API_KEY?.trim());
  if (!startupLogged && typeof process !== "undefined") {
    startupLogged = true;
    console.info(`[sarvam] SARVAM_API_KEY configured: ${present}`);
  }
  return present;
}

export function mapToSarvamLanguageCode(raw?: string | null): string {
  const trimmed = (raw || "").trim();
  if (SARVAM_SUPPORTED_LANGUAGES.has(trimmed)) return trimmed;
  const base = trimmed.split("-")[0]?.toLowerCase();
  const byIso: Record<string, string> = {
    en: "en-IN",
    hi: "hi-IN",
    kn: "kn-IN",
    ta: "ta-IN",
    te: "te-IN",
    mr: "mr-IN",
    bn: "bn-IN",
    as: "as-IN",
    gu: "gu-IN",
    ml: "ml-IN",
    or: "od-IN",
    od: "od-IN",
    pa: "pa-IN",
  };
  return (base && byIso[base]) || "en-IN";
}

export function classifySarvamHttpStatus(status: number): SarvamFailureReason {
  if (status === 401 || status === 403) return "auth";
  if (status === 400 || status === 422) return "invalid_params";
  if (status === 402 || status === 429) return "rate_limited";
  if (status === 408 || status === 504) return "timeout";
  if (status >= 500) return "network";
  return "unknown";
}

export function humanReasonForSarvamFailure(reason?: SarvamFailureReason): string {
  switch (reason) {
    case "missing_key":
      return "Sarvam key missing — using device voice.";
    case "auth":
      return "Sarvam API key invalid — using device voice.";
    case "rate_limited":
      return "Sarvam limit reached — using device voice.";
    case "network":
      return "No internet or Sarvam unreachable — using device voice.";
    case "timeout":
      return "Sarvam timed out — using device voice.";
    case "invalid_params":
      return "Sarvam rejected voice parameters — using device voice.";
    case "decode_failure":
      return "Sarvam audio could not be decoded — using device voice.";
    default:
      return "Sarvam voice unavailable — using device voice.";
  }
}

export function sanitizeBodyForLog(raw: string): string {
  return raw
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}
