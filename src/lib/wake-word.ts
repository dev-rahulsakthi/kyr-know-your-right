/**
 * Wake-word detection and continuous SpeechRecognition controller for Hands-free mode.
 * Runs strictly in the browser; never sends wake-listening audio to KYR servers or Sarvam.
 * Indic-script wake phrases below need native-speaker review.
 */

export const WAKE_PHRASES: readonly string[] = [
  "hey kural",
  "hey kurl",
  "hey carol",
  "hey kurel",
  "hey koral",
  "hey keral",
  "hey kerala",
  "hey gural",
  "hey kurul",
  "hey quarrel",
  "ok kural",
  "okay kural",
  "hello kural",
  "namaste kural",
  "hey coral",
  "hey choral",
  "hey corral",
  "hey cural",
  "hey kurral",
  "hey kooral",
  "hey kuraal",
  "hey kyr",
  "ok kyr",
];

export const FILLER_PHRASES: readonly string[] = [
  "okay",
  "ok",
  "hmm",
  "yes",
  "yeah",
  "uh",
  "um",
  "thank you",
  "hello",
  "hi",
];

export const MIN_HANDS_FREE_WORDS = 3;

export const INDIC_WAKE_PHRASES: readonly string[] = [
  "हे कुरल",
  "हे कुराल",
  "हेय कुरल",
  "ஹே குறள்",
  "ஹே குரல்",
  "ஹேய் குறள்",
  "হে কুরাল",
  "হেই কুরাল",
];

const GREETING_TOKENS = new Set([
  "hey",
  "hay",
  "hi",
  "hello",
  "ok",
  "okay",
  "a",
  "ay",
  "he",
]);

const KURAL_FUZZY_RE =
  /^(k|c|q|ch)(u|oo|o|a|i)(r|rr|d)(a|aa|u|e|i)?(l|ll|lu)$/;

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = tmp;
    }
  }
  return dp[n];
}

export function isKuralLikeToken(token: string): boolean {
  if (!token || token.length < 3) return false;
  if (token === "kyr" || token === "kural") return true;
  if (KURAL_FUZZY_RE.test(token)) return true;
  if (token.length >= 4 && levenshtein(token, "kural") <= 2) return true;
  return false;
}

export const WAKE_DEBOUNCE_MS = 2000;
export const WAKE_RESTART_BASE_MS = 50;
export const WAKE_RESTART_MAX_MS = 2000;
export const WAKE_MAX_NETWORK_RETRIES = 3;

export interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length?: number;
  [index: number]: { transcript?: string } | undefined;
}

export interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export type RecognitionFactory = () => SpeechRecognitionInstanceLike | null;

/**
 * Normalizes a transcript by lowercasing, stripping punctuation, and collapsing whitespace.
 */
export function normalizeTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Checks whether a transcript contains any configured wake phrase on whole-word boundaries.
 * Prevents false positives such as "they care" matching "hey care".
 */
export function matchesWakePhrase(
  transcript: string,
  phrases: readonly string[] = WAKE_PHRASES
): string | null {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;

  for (const rawPhrase of phrases) {
    const phrase = normalizeTranscript(rawPhrase);
    if (!phrase) continue;
    const pattern = new RegExp(`(?:^|\\s)${escapeRegex(phrase)}(?:$|\\s)`);
    if (pattern.test(normalized)) {
      return phrase;
    }
  }
  return null;
}

/**
 * Fuzzy wake-word matcher:
 * - Checks exact WAKE_PHRASES and INDIC_WAKE_PHRASES within the first 6 words
 * - Checks a greeting token directly followed by a kural-like token within the first 6 words
 */
export function matchesWakePhraseFuzzy(
  transcript: string,
  phrases: readonly string[] = WAKE_PHRASES
): string | null {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;

  const words = normalized.split(" ").filter(Boolean).slice(0, 6);
  const headText = words.join(" ");

  const exact = matchesWakePhrase(headText, [...phrases, ...INDIC_WAKE_PHRASES]);
  if (exact) return exact;

  for (let i = 0; i < words.length - 1; i++) {
    if (GREETING_TOKENS.has(words[i]) && isKuralLikeToken(words[i + 1])) {
      return `${words[i]} ${words[i + 1]}`;
    }
  }
  return null;
}

export interface HandsFreeFilterResult {
  accepted: boolean;
  cleaned: string;
  reason?: "empty" | "wake-only" | "filler" | "too-short";
}

/**
 * Filters a hands-free transcript before sending to /api/chat:
 * - Strips any leading wake phrase (preserving the rest of the question)
 * - Rejects empty, wake-only, filler-only, or <3-word utterances
 */
export function filterHandsFreeTranscript(
  rawTranscript: string,
  phrases: readonly string[] = WAKE_PHRASES,
  fillers: readonly string[] = FILLER_PHRASES
): HandsFreeFilterResult {
  const trimmedRaw = rawTranscript.trim();
  const normalized = normalizeTranscript(trimmedRaw);
  if (!normalized) {
    return { accepted: false, cleaned: "", reason: "empty" };
  }

  let remainingNorm = normalized;
  let cleaned = trimmedRaw;
  let strippedWake = false;

  // Strip longest matching leading wake phrase
  const sortedPhrases = [...phrases]
    .map((p) => normalizeTranscript(p))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const phrase of sortedPhrases) {
    if (remainingNorm === phrase) {
      return { accepted: false, cleaned: "", reason: "wake-only" };
    }
    if (remainingNorm.startsWith(`${phrase} `)) {
      strippedWake = true;
      remainingNorm = remainingNorm.slice(phrase.length).trim();
      const wakeWords = phrase.split(" ");
      const rawPattern = new RegExp(
        `^[^\\p{L}\\p{N}]*${wakeWords.map(escapeRegex).join("[^\\p{L}\\p{N}]+")}[^\\p{L}\\p{N}]*`,
        "iu"
      );
      cleaned = trimmedRaw.replace(rawPattern, "").trim();
      break;
    }
  }

  if (!remainingNorm) {
    return {
      accepted: false,
      cleaned: "",
      reason: strippedWake ? "wake-only" : "empty",
    };
  }

  const normalizedFillers = new Set(fillers.map((f) => normalizeTranscript(f)));
  const words = remainingNorm.split(" ").filter(Boolean);
  if (
    normalizedFillers.has(remainingNorm) ||
    words.every((w) => normalizedFillers.has(w))
  ) {
    return { accepted: false, cleaned: "", reason: "filler" };
  }

  if (words.length < MIN_HANDS_FREE_WORDS) {
    return { accepted: false, cleaned: "", reason: "too-short" };
  }

  return { accepted: true, cleaned: cleaned || remainingNorm };
}

export interface WakeWordControllerOptions {
  onWake: (matchedPhrase: string) => void;
  onPermissionDenied: (message: string) => void;
  onNetworkPaused: (message: string) => void;
  onAudioCaptureError: (message: string) => void;
  onEvent?: (eventName: string) => void;
  isSpeaking?: () => boolean;
  phrases?: readonly string[];
  recognitionFactory?: RecognitionFactory;
  debounceMs?: number;
  restartBaseMs?: number;
  restartMaxMs?: number;
  maxNetworkRetries?: number;
}

export interface WakeWordController {
  start: () => void;
  stop: () => void;
  abortAndWaitForEnd: (timeoutMs?: number) => Promise<void>;
  isRunning: () => boolean;
}

function defaultRecognitionFactory(): SpeechRecognitionInstanceLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

/**
 * Creates a resilient continuous SpeechRecognition controller for wake-phrase detection.
 * Automatically restarts on "end" with exponential backoff and handles browser speech errors.
 */
export function createWakeWordController(
  options: WakeWordControllerOptions
): WakeWordController {
  const phrases = options.phrases ?? WAKE_PHRASES;
  const factory = options.recognitionFactory ?? defaultRecognitionFactory;
  const debounceMs = options.debounceMs ?? WAKE_DEBOUNCE_MS;
  const restartBaseMs = options.restartBaseMs ?? WAKE_RESTART_BASE_MS;
  const restartMaxMs = options.restartMaxMs ?? WAKE_RESTART_MAX_MS;
  const maxNetworkRetries =
    options.maxNetworkRetries ?? WAKE_MAX_NETWORK_RETRIES;

  let active = false;
  let recognition: SpeechRecognitionInstanceLike | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let restartBackoffMs = restartBaseMs;
  let networkRetryCount = 0;
  let lastWakeAt = 0;
  let fatalStop = false;

  const clearRestartTimer = () => {
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  };

  const cleanupInstance = () => {
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      if (typeof recognition.abort === "function") {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } catch {
      // ignore abort/stop errors when already ended
    }
    recognition = null;
  };

  const scheduleRestart = (delayMs: number) => {
    clearRestartTimer();
    if (!active || fatalStop) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (active && !fatalStop) {
        startSession();
      }
    }, delayMs);
  };

  const startSession = () => {
    if (!active || fatalStop) return;
    cleanupInstance();

    const instance = factory();
    if (!instance) {
      fatalStop = true;
      active = false;
      return;
    }

    instance.continuous = true;
    instance.interimResults = true;
    instance.lang = "en-IN";
    instance.maxAlternatives = 5;

    let sessionHadError = false;
    instance.onresult = (event) => {
      options.onEvent?.("result");
      if (!active || fatalStop) return;
      if (options.isSpeaking?.()) return;

      // Reset backoff once speech results arrive cleanly
      restartBackoffMs = restartBaseMs;
      networkRetryCount = 0;

      const startIdx = event.resultIndex ?? 0;
      for (let i = startIdx; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        const prevTranscript =
          i > 0 ? event.results[i - 1]?.[0]?.transcript?.trim() || "" : "";
        const altCount = Math.min(result.length ?? 5, 5);
        for (let alt = 0; alt < altCount; alt++) {
          const transcript = result[alt]?.transcript || "";
          if (!transcript) continue;
          const matched =
            matchesWakePhraseFuzzy(transcript, phrases) ??
            (prevTranscript
              ? matchesWakePhraseFuzzy(`${prevTranscript} ${transcript}`, phrases)
              : null);
          if (matched) {
            const now = Date.now();
            if (now - lastWakeAt < debounceMs) {
              return;
            }
            lastWakeAt = now;
            options.onEvent?.("wake");
            options.onWake(matched);
            return;
          }
        }
      }
    };

    instance.onerror = (event) => {
      const err = event?.error || "";
      options.onEvent?.(`error:${err || "unknown"}`);
      if (!active) return;

      if (err === "not-allowed" || err === "service-not-allowed") {
        fatalStop = true;
        stop();
        options.onPermissionDenied(
          "Microphone permission was denied. Hands-free mode turned off."
        );
        return;
      }

      if (err === "audio-capture") {
        fatalStop = true;
        stop();
        options.onAudioCaptureError("No microphone found");
        return;
      }

      if (err === "network") {
        sessionHadError = true;
        networkRetryCount += 1;
        if (networkRetryCount > maxNetworkRetries) {
          fatalStop = true;
          stop();
          options.onNetworkPaused(
            "Hands-free paused, check your internet"
          );
          return;
        }
        const delay = Math.min(restartBackoffMs, restartMaxMs);
        restartBackoffMs = Math.min(restartBackoffMs * 2, restartMaxMs);
        cleanupInstance();
        scheduleRestart(delay);
        return;
      }

      if (err && err !== "no-speech") {
        sessionHadError = true;
      }
      // "no-speech" and "aborted" restart quietly via onend/backoff
    };

    instance.onend = () => {
      options.onEvent?.("end");
      recognition = null;
      if (!active || fatalStop) return;
      if (!sessionHadError) {
        restartBackoffMs = restartBaseMs;
        scheduleRestart(restartBaseMs);
        return;
      }
      const delay = Math.min(restartBackoffMs, restartMaxMs);
      restartBackoffMs = Math.min(restartBackoffMs * 2, restartMaxMs);
      scheduleRestart(delay);
    };

    recognition = instance;
    try {
      options.onEvent?.("start");
      instance.start();
    } catch {
      const delay = Math.min(restartBackoffMs, restartMaxMs);
      restartBackoffMs = Math.min(restartBackoffMs * 2, restartMaxMs);
      scheduleRestart(delay);
    }
  };

  const start = () => {
    if (active) return;
    active = true;
    fatalStop = false;
    restartBackoffMs = restartBaseMs;
    networkRetryCount = 0;
    startSession();
  };

  const stop = () => {
    active = false;
    clearRestartTimer();
    cleanupInstance();
  };

  const abortAndWaitForEnd = (timeoutMs = 600): Promise<void> => {
    active = false;
    clearRestartTimer();
    const inst = recognition;
    recognition = null;
    if (!inst) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        inst.onresult = null;
        inst.onerror = null;
        inst.onend = null;
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);
      inst.onresult = null;
      inst.onerror = null;
      inst.onend = () => {
        options.onEvent?.("end");
        finish();
      };
      try {
        options.onEvent?.("abort");
        if (typeof inst.abort === "function") {
          inst.abort();
        } else {
          inst.stop();
        }
      } catch {
        finish();
      }
    });
  };

  return {
    start,
    stop,
    abortAndWaitForEnd,
    isRunning: () => active,
  };
}
