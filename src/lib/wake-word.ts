/**
 * Wake-word detection and continuous SpeechRecognition controller for Hands-free mode.
 * Runs strictly in the browser; never sends wake-listening audio to KYR servers or Sarvam.
 * Indic-script wake phrases below need native-speaker review.
 */

export const WAKE_PHRASES: readonly string[] = [
  "hey kural",
  "hey kurl",
  "hey curl",
  "hey carol",
  "hey kurel",
  "hey koral",
  "hey keral",
  "hey kerala",
  "hey gural",
  "hey gurul",
  "hey goral",
  "hey kurul",
  "hey kuril",
  "hey kurala",
  "hey quarrel",
  "hey cruel",
  "hey karol",
  "hey karl",
  "hey krill",
  "hey kura",
  "hey kora",
  "hey rural",
  "hey mural",
  "hey khural",
  "hey qural",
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
  "hi kural",
  "kural",
  "a kural",
  "eh kural",
  "he kural",
  "ay kural",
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
  "हेय कुराल",
  "ए कुरल",
  "ए कुराल",
  "हे कोरल",
  "हे करल",
  "है कुरल",
  "हैं कुरल",
  "ओके कुरल",
  "ஹே குறள்",
  "ஹே குரல்",
  "ஹேய் குறள்",
  "ஹேய் குரல்",
  "ஏ குறள்",
  "ஏ குரல்",
  "ஹே கோரல்",
  "ஓகே குறள்",
  "ஓகே குரல்",
  "হে কুরাল",
  "হেই কুরাল",
  "হে কুরল",
  "হেই কুরল",
  "এ কুরাল",
  "হে কোরাল",
  "ওকে কুরাল",
  "ಹೇ ಕುರಲ್",
  "ಹೇ ಕುರಾಲ್",
  "ಹಾಯ್ ಕುರಲ್",
  "ಓಕೆ ಕುರಲ್",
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
  "eh",
  "ae",
  "ei",
  "ey",
  "oye",
  "namaste",
  "vanakkam",
]);

const FUSED_GREETING_PREFIXES = ["okay", "hey", "hay", "ok"] as const;

const KURAL_FUZZY_RE =
  /^(kh?|c|q|ch|gh?)(u|oo|o|a|i|e)(r|rr|d)(a|aa|u|e|i|o)?(l|ll|lu)$/;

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
export const WAKE_RESTART_BASE_MS = 100;
export const WAKE_RESTART_MAX_MS = 2000;
export const WAKE_MAX_NETWORK_RETRIES = 5;
export const WAKE_IDLE_RESTART_MS = 15_000;

export interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length?: number;
  [index: number]: { transcript?: string; confidence?: number } | undefined;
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
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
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
 * - Checks fused greeting+kural tokens (e.g. "heykural")
 * - Checks a greeting token directly followed by a kural-like token (or 2-part split kural, e.g. "hey ku ral") within the first 6 words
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

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    for (const prefix of FUSED_GREETING_PREFIXES) {
      if (w.length > prefix.length + 2 && w.startsWith(prefix)) {
        const rest = w.slice(prefix.length);
        if (isKuralLikeToken(rest)) {
          return w;
        }
      }
    }
    if (i < words.length - 1 && GREETING_TOKENS.has(w) && isKuralLikeToken(words[i + 1])) {
      return `${w} ${words[i + 1]}`;
    }
    if (
      i < words.length - 2 &&
      GREETING_TOKENS.has(w) &&
      isKuralLikeToken(words[i + 1] + words[i + 2])
    ) {
      return `${w} ${words[i + 1]} ${words[i + 2]}`;
    }
  }
  return null;
}

/**
 * Matches a wake phrase in a live continuous speech-recognition segment,
 * checking both the leading window and (if longer than 6 words) the trailing 6 words.
 */
export function matchWakeInStreamSegment(
  transcript: string,
  phrases: readonly string[] = WAKE_PHRASES
): string | null {
  const headMatch = matchesWakePhraseFuzzy(transcript, phrases);
  if (headMatch) return headMatch;

  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;
  const words = normalized.split(" ").filter(Boolean);
  if (words.length <= 6) return null;

  return matchesWakePhraseFuzzy(words.slice(-6).join(" "), phrases);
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
  fillers: readonly string[] = FILLER_PHRASES,
  minWords = MIN_HANDS_FREE_WORDS
): HandsFreeFilterResult {
  const trimmedRaw = rawTranscript.trim();
  const normalized = normalizeTranscript(trimmedRaw);
  if (!normalized) {
    return { accepted: false, cleaned: "", reason: "empty" };
  }

  let remainingNorm = normalized;
  let cleaned = trimmedRaw;
  let strippedWake = false;

  // Strip longest matching leading wake phrase (including Indic & fuzzy leading phrases)
  const sortedPhrases = [...phrases, ...INDIC_WAKE_PHRASES]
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

  if (!strippedWake) {
    const headWords = remainingNorm.split(" ").filter(Boolean).slice(0, 3);
    const fuzzyHead = matchesWakePhraseFuzzy(headWords.join(" "), phrases);
    if (fuzzyHead && remainingNorm === fuzzyHead) {
      return { accepted: false, cleaned: "", reason: "wake-only" };
    }
    if (fuzzyHead && remainingNorm.startsWith(`${fuzzyHead} `)) {
      strippedWake = true;
      remainingNorm = remainingNorm.slice(fuzzyHead.length).trim();
      const wakeWords = fuzzyHead.split(" ");
      const rawPattern = new RegExp(
        `^[^\\p{L}\\p{N}]*${wakeWords.map(escapeRegex).join("[^\\p{L}\\p{N}]+")}[^\\p{L}\\p{N}]*`,
        "iu"
      );
      cleaned = trimmedRaw.replace(rawPattern, "").trim();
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

  if (words.length < minWords) {
    return { accepted: false, cleaned: "", reason: "too-short" };
  }

  return { accepted: true, cleaned: cleaned || remainingNorm };
}

const FOLLOW_UP_FILLERS = FILLER_PHRASES.filter(
  (word) => word !== "yes" && word !== "yeah" && word !== "ok" && word !== "okay"
);

export function filterVoiceCaptureTranscript(
  transcript: string,
  { allowShort = false, followUp = false } = {}
): HandsFreeFilterResult {
  return filterHandsFreeTranscript(
    transcript,
    WAKE_PHRASES,
    followUp ? FOLLOW_UP_FILLERS : FILLER_PHRASES,
    followUp || allowShort ? 1 : MIN_HANDS_FREE_WORDS
  );
}

export interface WakeWordMatchContext {
  transcript: string;
  isFinal: boolean;
}

export interface WakeDebugLogEntry {
  type: "start" | "audiostart" | "ready" | "soundstart" | "speechstart" | "result" | "wake" | "end" | "error";
  timestamp: number;
  rawTranscript?: string;
  alternatives?: string[];
  confidence?: number;
  matched?: string | null;
  latencyMs?: number;
  error?: string;
}

export interface WakeWordControllerOptions {
  onWake: (matchedPhrase: string, context?: WakeWordMatchContext) => void;
  onPermissionDenied: (message: string) => void;
  onNetworkPaused: (message: string) => void;
  onAudioCaptureError: (message: string) => void;
  onEvent?: (eventName: string) => void;
  onReady?: () => void;
  onNotReady?: () => void;
  debugLog?: (entry: WakeDebugLogEntry) => void;
  isSpeaking?: () => boolean;
  lang?: string;
  phrases?: readonly string[];
  recognitionFactory?: RecognitionFactory;
  debounceMs?: number;
  restartBaseMs?: number;
  restartMaxMs?: number;
  maxNetworkRetries?: number;
  idleRestartMs?: number;
}

export interface WakeWordController {
  start: () => void;
  stop: () => void;
  abortAndWaitForEnd: (timeoutMs?: number) => Promise<void>;
  isRunning: () => boolean;
  isReady?: () => boolean;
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
  const idleRestartMs = options.idleRestartMs ?? WAKE_IDLE_RESTART_MS;
  const recognitionLang = options.lang || "en-IN";

  let active = false;
  let ready = false;
  let startAt = 0;
  let recognition: SpeechRecognitionInstanceLike | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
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

  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const resetIdleTimer = () => {
    clearIdleTimer();
    if (!active || fatalStop || idleRestartMs <= 0) return;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (!active || fatalStop) return;
      if (options.isSpeaking?.()) {
        resetIdleTimer();
        return;
      }
      options.onEvent?.("idle-restart");
      startSession();
    }, idleRestartMs);
  };

  const cleanupInstance = () => {
    if (ready) {
      ready = false;
      options.onNotReady?.();
    }
    if (!recognition) return;
    recognition.onstart = null;
    recognition.onaudiostart = null;
    recognition.onsoundstart = null;
    recognition.onspeechstart = null;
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
    instance.lang = recognitionLang;
    instance.maxAlternatives = 5;

    startAt = Date.now();
    options.debugLog?.({ type: "start", timestamp: startAt });

    const markReady = (sourceEvent: "audiostart" | "ready") => {
      resetIdleTimer();
      const now = Date.now();
      if (!ready) {
        ready = true;
        options.onEvent?.(sourceEvent);
        options.onReady?.();
      }
      options.debugLog?.({
        type: sourceEvent,
        timestamp: now,
        latencyMs: now - startAt,
      });
    };

    instance.onaudiostart = () => markReady("audiostart");
    instance.onstart = () => markReady("ready");
    instance.onsoundstart = () => {
      resetIdleTimer();
      options.onEvent?.("soundstart");
      options.debugLog?.({ type: "soundstart", timestamp: Date.now() });
    };
    instance.onspeechstart = () => {
      resetIdleTimer();
      options.onEvent?.("speechstart");
      options.debugLog?.({ type: "speechstart", timestamp: Date.now() });
    };

    let sessionHadError = false;
    instance.onresult = (event) => {
      options.onEvent?.("result");
      if (!active || fatalStop) return;
      if (options.isSpeaking?.()) return;

      // Reset backoff and idle watchdog once speech results arrive cleanly
      restartBackoffMs = restartBaseMs;
      networkRetryCount = 0;
      resetIdleTimer();

      const startIdx = Math.max(0, (event.resultIndex ?? 0) - 1);
      for (let i = startIdx; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        const prevResult = i > 0 ? event.results[i - 1] : undefined;
        const prevAltCount = prevResult ? Math.min(prevResult.length ?? 5, 5) : 0;
        const altCount = Math.min(result.length ?? 5, 5);
        for (let alt = 0; alt < altCount; alt++) {
          const transcript = result[alt]?.transcript || "";
          if (!transcript) continue;
          let matched = matchWakeInStreamSegment(transcript, phrases);
          if (!matched && prevResult) {
            const currHead = normalizeTranscript(transcript)
              .split(" ")
              .filter(Boolean)
              .slice(0, 4)
              .join(" ");
            if (currHead) {
              for (let pAlt = 0; pAlt < prevAltCount; pAlt++) {
                const prevText = prevResult[pAlt]?.transcript || "";
                const prevTail = normalizeTranscript(prevText)
                  .split(" ")
                  .filter(Boolean)
                  .slice(-3)
                  .join(" ");
                if (!prevTail) continue;
                matched = matchesWakePhraseFuzzy(`${prevTail} ${currHead}`, phrases);
                if (matched) break;
              }
            }
          }
          if (matched) {
            const now = Date.now();
            options.debugLog?.({
              type: "wake",
              timestamp: now,
              rawTranscript: transcript,
              confidence: result[alt]?.confidence,
              matched,
              latencyMs: startAt ? now - startAt : undefined,
            });
            if (now - lastWakeAt < debounceMs) {
              return;
            }
            lastWakeAt = now;
            options.onEvent?.("wake");
            options.onWake(matched, {
              transcript,
              isFinal: Boolean(result.isFinal),
            });
            return;
          }
        }
        const firstText = result[0]?.transcript || "";
        if (firstText) {
          options.debugLog?.({
            type: "result",
            timestamp: Date.now(),
            rawTranscript: firstText,
            alternatives: Array.from({ length: altCount }, (_, k) => result[k]?.transcript || "").filter(Boolean),
            confidence: result[0]?.confidence,
            matched: null,
          });
        }
      }
    };

    instance.onerror = (event) => {
      const err = event?.error || "";
      options.onEvent?.(`error:${err || "unknown"}`);
      options.debugLog?.({ type: "error", timestamp: Date.now(), error: err || "unknown" });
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
        sessionHadError = true;
        networkRetryCount += 1;
        if (networkRetryCount > maxNetworkRetries) {
          fatalStop = true;
          stop();
          options.onAudioCaptureError(
            "No microphone found or mic is in use by another app."
          );
          return;
        }
        const delay = Math.min(restartBackoffMs, restartMaxMs);
        restartBackoffMs = Math.min(restartBackoffMs * 2, restartMaxMs);
        cleanupInstance();
        scheduleRestart(delay);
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
      ready = false;
      options.onNotReady?.();
      options.onEvent?.("end");
      options.debugLog?.({ type: "end", timestamp: Date.now() });
      clearIdleTimer();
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
      resetIdleTimer();
    } catch {
      recognition = null;
      clearIdleTimer();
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
    clearIdleTimer();
    cleanupInstance();
  };

  const abortAndWaitForEnd = (timeoutMs = 600): Promise<void> => {
    active = false;
    clearRestartTimer();
    clearIdleTimer();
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
    isReady: () => active && ready,
  };
}
