import {
  utteranceSilenceMs,
  VAD_NO_SPEECH_TIMEOUT_MS,
  VAD_SAMPLE_INTERVAL_MS,
} from "./audio-recorder";
import type { VoiceTurnLog } from "./voice-turn";
import { LanguageCode } from "./types";
import { getCapabilities } from "./capabilities";
import { VoiceGender, clampSpeechRate } from "./settings";
import {
  classifySarvamHttpStatus,
  type SarvamFailureReason,
} from "./sarvam";
import {
  SAMPLE_SENTENCES,
  pickBrowserVoice,
} from "./voices";

let currentAudio: HTMLAudioElement | null = null;
let playbackCancelled = false;
let speakGeneration = 0;
let audioUnlocked = false;
let activeTtsAbort: AbortController | null = null;
let activePlaybackResolve: (() => void) | null = null;
let activeBrowserRecognition: BrowserSpeechHandle | null = null;
const spokenMessageIds = new Set<string>();
const sampleAudioCache = new Map<string, string[]>();

export function resetSpokenMessageDedupe(): void {
  spokenMessageIds.clear();
}

export interface SpeakResult {
  usedFallback: boolean;
  permanentFallback?: boolean;
  providerErrorReason?: SarvamFailureReason;
  noDeviceVoice?: boolean;
  playbackBlocked?: boolean;
  genderMismatch?: boolean;
}

const pinnedBrowserVoiceUris = new Map<string, string>();

/**
 * Unlocks audio playback on Safari/iOS by playing a silent 1-sample buffer inside a user gesture.
 */
export function unlockAudioPlayback(): void {
  if (audioUnlocked || typeof window === "undefined") return;
  audioUnlocked = true;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 200);
    }
  } catch {
    // ignore unlock errors
  }
}

export function stopSpeaking(): void {
  speakGeneration++;
  playbackCancelled = true;
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activePlaybackResolve) {
    const resolve = activePlaybackResolve;
    activePlaybackResolve = null;
    resolve();
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
  }
  if (getCapabilities().speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

function getReusableAudioElement(): HTMLAudioElement {
  if (!currentAudio) {
    currentAudio = new Audio();
  }
  return currentAudio;
}

function base64ToWavBlobUrl(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

async function playSingleBase64Wav(
  base64: string
): Promise<{ blocked: boolean }> {
  return new Promise((resolve) => {
    if (playbackCancelled) {
      resolve({ blocked: false });
      return;
    }
    const audio = getReusableAudioElement();
    const objectUrl = base64ToWavBlobUrl(base64);
    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };
    const finish = (blocked: boolean) => {
      if (settled) return;
      settled = true;
      if (activePlaybackResolve === stopResolve) {
        activePlaybackResolve = null;
      }
      cleanup();
      resolve({ blocked });
    };
    const stopResolve = () => finish(false);
    activePlaybackResolve = stopResolve;

    audio.src = objectUrl;
    audio.load();
    audio.onended = () => finish(false);
    audio.onerror = () => finish(false);
    audio
      .play()
      .then(() => {
        // playing normally; onended will resolve
      })
      .catch(() => finish(true));
  });
}

async function waitForVoices(timeoutMs = 500): Promise<SpeechSynthesisVoice[]> {
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.("voiceschanged", onChange);
      resolve(window.speechSynthesis.getVoices());
    };
    const onChange = () => finish();
    const timer = setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.("voiceschanged", onChange);
  });
}

export async function speakWithBrowser(
  text: string,
  languageCode: LanguageCode,
  gender: VoiceGender = "female",
  speechRate = 1.0,
  expectedGen?: number
): Promise<{ noDeviceVoice: boolean; genderMismatch: boolean }> {
  if (
    !getCapabilities().speechSynthesis ||
    playbackCancelled ||
    (expectedGen !== undefined && expectedGen !== speakGeneration)
  ) {
    return { noDeviceVoice: true, genderMismatch: false };
  }

  const existingVoices = window.speechSynthesis.getVoices();
  const voices = (existingVoices.length > 0 ? existingVoices : await waitForVoices(1500))
    .filter((voice) => voice.localService);
  if (
    playbackCancelled ||
    (expectedGen !== undefined && expectedGen !== speakGeneration)
  ) {
    return { noDeviceVoice: false, genderMismatch: false };
  }
  if (voices.length === 0) return { noDeviceVoice: true, genderMismatch: false };
  let matchedVoice: SpeechSynthesisVoice | undefined;
  let genderMismatch = false;

  if (voices.length > 0) {
    const cacheKey = `${languageCode}:${gender}`;
    const pinnedUri = pinnedBrowserVoiceUris.get(cacheKey);
    const pinnedVoice = pinnedUri
      ? voices.find((v) => v.voiceURI === pinnedUri)
      : undefined;

    if (pinnedVoice) {
      matchedVoice = pinnedVoice;
    } else {
      const picked = pickBrowserVoice(voices, languageCode, gender);
      if (!picked.hasLanguageVoice) {
        return { noDeviceVoice: true, genderMismatch: false };
      }
      matchedVoice = picked.voice;
      genderMismatch = !picked.genderMatched;
      if (matchedVoice?.voiceURI) {
        pinnedBrowserVoiceUris.set(cacheKey, matchedVoice.voiceURI);
      }
    }
  }

  return new Promise((resolve) => {
    if (playbackCancelled) {
      resolve({ noDeviceVoice: false, genderMismatch });
      return;
    }
    const cleaned = text
      .replace(/\*\*/g, "")
      .trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = languageCode;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
    utterance.rate = clampSpeechRate(speechRate);
    let settled = false;
    const finish = (noDeviceVoice: boolean) => {
      if (settled) return;
      settled = true;
      if (activePlaybackResolve === stopResolve) {
        activePlaybackResolve = null;
      }
      resolve({ noDeviceVoice, genderMismatch });
    };
    const stopResolve = () => finish(false);
    activePlaybackResolve = stopResolve;

    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(playbackCancelled ? false : true);
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
    } catch {
      // ignore resume errors
    }
    window.speechSynthesis.speak(utterance);
  });
}

const ABBREVIATIONS = new Set([
  "dr",
  "mr",
  "mrs",
  "ms",
  "rs",
  "sec",
  "art",
  "no",
  "vs",
  "etc",
  "e.g",
  "i.e",
  "st",
  "prof",
  "adv",
  "u.s",
]);

function cleanTtsText(text: string): string {
  return text
    .replace(/\*\*/g, "")
    .trim();
}

/**
 * Splits reply text into natural sentences for pipelined TTS playback,
 * preserving abbreviations and decimal numbers and capping each chunk at maxChars.
 */
export function splitSentencesForTts(text: string, maxChars = 2500): string[] {
  const cleaned = cleanTtsText(text);
  if (!cleaned) return [];

  const sentences: string[] = [];
  let current = "";
  const lines = cleaned.split(/\n+/);

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;

    let i = 0;
    while (i < trimmedLine.length) {
      const ch = trimmedLine[i];
      current += ch;

      const isEndPunct = ch === "।" || ch === "॥" || ch === "!" || ch === "?" || ch === ".";
      if (isEndPunct) {
        const nextChar = trimmedLine[i + 1];
        const prevChar = i > 0 ? trimmedLine[i - 1] : "";
        const atBoundary = nextChar === undefined || /\s/.test(nextChar);

        let shouldSplit = atBoundary;
        if (shouldSplit && ch === ".") {
          if (/\d/.test(prevChar) && nextChar !== undefined && /\d/.test(nextChar)) {
            shouldSplit = false;
          } else {
            const match = current.match(/([A-Za-z.]+)\.$/);
            if (match && ABBREVIATIONS.has(match[1].toLowerCase())) {
              shouldSplit = false;
            }
          }
        }

        if (shouldSplit) {
          const pushed = current.trim();
          if (pushed) {
            if (pushed.length <= maxChars) {
              sentences.push(pushed);
            } else {
              for (let k = 0; k < pushed.length; k += maxChars) {
                sentences.push(pushed.slice(k, k + maxChars));
              }
            }
          }
          current = "";
        }
      }
      i++;
    }

    const rem = current.trim();
    if (rem) {
      if (rem.length <= maxChars) {
        sentences.push(rem);
      } else {
        for (let k = 0; k < rem.length; k += maxChars) {
          sentences.push(rem.slice(k, k + maxChars));
        }
      }
      current = "";
    }
  }

  return sentences;
}

async function fetchVoiceChunks(
  sentence: string,
  languageCode: LanguageCode,
  gender: VoiceGender,
  rate: number
): Promise<{
  ok: boolean;
  permanentFallback?: boolean;
  reason?: SarvamFailureReason;
  audios?: string[];
}> {
  activeTtsAbort = new AbortController();
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: activeTtsAbort.signal,
      body: JSON.stringify({
        text: sentence,
        target_language_code: languageCode,
        speaker: gender,
        pace: rate,
      }),
    });
    activeTtsAbort = null;
    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as {
        reason?: SarvamFailureReason;
      } | null;
      const reason =
        errJson?.reason ??
        (res.status === 503 ? "missing_key" : classifySarvamHttpStatus(res.status));
      const permanentFallback =
        res.status === 401 ||
        res.status === 402 ||
        res.status === 403 ||
        res.status === 503;
      return { ok: false, permanentFallback, reason };
    }
    const data = (await res.json().catch(() => null)) as { audios?: unknown } | null;
    if (
      !data ||
      !Array.isArray(data.audios) ||
      data.audios.length === 0 ||
      typeof data.audios[0] !== "string"
    ) {
      return { ok: false, reason: "decode_failure" };
    }
    return { ok: true, audios: data.audios as string[] };
  } catch (err) {
    activeTtsAbort = null;
    const isAbort = err instanceof Error && err.name === "AbortError";
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return {
      ok: false,
      reason: isAbort ? "timeout" : offline ? "network" : "network",
    };
  }
}

export async function speakText(
  text: string,
  languageCode: LanguageCode,
  useServerVoice: boolean,
  gender: VoiceGender = "female",
  speechRate = 1.0,
  onFirstAudio?: () => void,
  messageId?: string
): Promise<SpeakResult> {
  if (messageId && spokenMessageIds.has(messageId)) {
    return { usedFallback: false };
  }
  stopSpeaking();
  const myGen = ++speakGeneration;
  playbackCancelled = false;
  if (messageId) {
    if (spokenMessageIds.size >= 200) {
      const oldest = spokenMessageIds.values().next().value;
      if (oldest) spokenMessageIds.delete(oldest);
    }
    spokenMessageIds.add(messageId);
  }
  const rate = clampSpeechRate(speechRate);
  let firstAudioFired = false;
  const markFirstAudio = () => {
    if (!firstAudioFired) {
      firstAudioFired = true;
      onFirstAudio?.();
    }
  };

  if (!useServerVoice) {
    markFirstAudio();
    const res = await speakWithBrowser(text, languageCode, gender, rate, myGen);
    return {
      usedFallback: true,
      noDeviceVoice: res.noDeviceVoice,
      genderMismatch: res.genderMismatch,
    };
  }

  const sentences = splitSentencesForTts(text);
  if (sentences.length === 0) {
    return { usedFallback: false };
  }

  try {
    let pendingFetch: Promise<{
      ok: boolean;
      permanentFallback?: boolean;
      reason?: SarvamFailureReason;
      audios?: string[];
    }> = fetchVoiceChunks(sentences[0], languageCode, gender, rate);

    for (let idx = 0; idx < sentences.length; idx++) {
      const fetched = await pendingFetch;
      if (playbackCancelled || myGen !== speakGeneration) {
        return { usedFallback: false };
      }

      if (!fetched.ok || !fetched.audios) {
        if (firstAudioFired) {
          return { usedFallback: false, providerErrorReason: fetched.reason };
        }
        const remainingText = sentences.slice(idx).join(" ");
        markFirstAudio();
        const browserRes = await speakWithBrowser(
          remainingText,
          languageCode,
          gender,
          rate,
          myGen
        );
        return {
          usedFallback: true,
          permanentFallback: fetched.permanentFallback,
          providerErrorReason: fetched.reason,
          noDeviceVoice: browserRes.noDeviceVoice,
          genderMismatch: browserRes.genderMismatch,
        };
      }

      if (idx + 1 < sentences.length && !playbackCancelled && myGen === speakGeneration) {
        pendingFetch = fetchVoiceChunks(
          sentences[idx + 1],
          languageCode,
          gender,
          rate
        );
      }

      for (const chunk of fetched.audios) {
        if (playbackCancelled || myGen !== speakGeneration) break;
        markFirstAudio();
        const playRes = await playSingleBase64Wav(chunk);
        if (playbackCancelled || myGen !== speakGeneration) {
          return { usedFallback: false };
        }
        if (playRes.blocked) {
          return { usedFallback: false, playbackBlocked: true };
        }
      }
    }

    return { usedFallback: false };
  } catch {
    activeTtsAbort = null;
    if (playbackCancelled) {
      return { usedFallback: false };
    }
    markFirstAudio();
    const browserRes = await speakWithBrowser(
      text,
      languageCode,
      gender,
      rate
    );
    return {
      usedFallback: true,
      noDeviceVoice: browserRes.noDeviceVoice,
      genderMismatch: browserRes.genderMismatch,
    };
  }
}

/**
 * Plays a short sample sentence in the chosen language and voice gender,
 * caching Vertex WAV chunks in memory per language+gender+rate to save credits.
 */
export async function playSampleVoice(
  languageCode: LanguageCode,
  useServerVoice: boolean,
  gender: VoiceGender,
  speechRate = 1.0
): Promise<SpeakResult> {
  stopSpeaking();
  playbackCancelled = false;
  const rate = clampSpeechRate(speechRate);
  const text = SAMPLE_SENTENCES[languageCode] || SAMPLE_SENTENCES["en-IN"];

  if (!useServerVoice) {
    const res = await speakWithBrowser(text, languageCode, gender, rate);
    return {
      usedFallback: true,
      noDeviceVoice: res.noDeviceVoice,
      genderMismatch: res.genderMismatch,
    };
  }

  const cacheKey = `${languageCode}:${gender}:${rate}`;
  const cached = sampleAudioCache.get(cacheKey);
  if (cached && cached.length > 0) {
    for (const chunk of cached) {
      if (playbackCancelled) break;
      const playRes = await playSingleBase64Wav(chunk);
      if (playRes.blocked) {
        return { usedFallback: false, playbackBlocked: true };
      }
    }
    return { usedFallback: false };
  }

  try {
    activeTtsAbort = new AbortController();
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: activeTtsAbort.signal,
      body: JSON.stringify({
        text,
        target_language_code: languageCode,
        speaker: gender,
        pace: rate,
      }),
    });
    activeTtsAbort = null;

    if (playbackCancelled) {
      return { usedFallback: false };
    }

    if (!res.ok) {
      const isPermanent =
        res.status === 401 ||
        res.status === 402 ||
        res.status === 403 ||
        res.status === 503;
      const browserRes = await speakWithBrowser(
        text,
        languageCode,
        gender,
        rate
      );
      return {
        usedFallback: true,
        permanentFallback: isPermanent,
        noDeviceVoice: browserRes.noDeviceVoice,
        genderMismatch: browserRes.genderMismatch,
      };
    }

    const data = (await res.json()) as { audios?: string[] };
    if (!Array.isArray(data.audios) || data.audios.length === 0) {
      const browserRes = await speakWithBrowser(
        text,
        languageCode,
        gender,
        rate
      );
      return {
        usedFallback: true,
        noDeviceVoice: browserRes.noDeviceVoice,
        genderMismatch: browserRes.genderMismatch,
      };
    }

    sampleAudioCache.set(cacheKey, data.audios);
    for (const chunk of data.audios) {
      if (playbackCancelled) break;
      const playRes = await playSingleBase64Wav(chunk);
      if (playRes.blocked) {
        return { usedFallback: false, playbackBlocked: true };
      }
    }
    return { usedFallback: false };
  } catch {
    const browserRes = await speakWithBrowser(text, languageCode, gender, rate);
    return {
      usedFallback: true,
      noDeviceVoice: browserRes.noDeviceVoice,
      genderMismatch: browserRes.genderMismatch,
    };
  }
}

export interface BrowserSpeechHandle {
  stop: () => void;
  abort: () => void;
}

export interface BrowserSpeechOptions {
  followUp?: boolean;
  noSpeechTimeoutMs?: number;
  onHangover?: (hanging: boolean) => void;
  log?: VoiceTurnLog;
}

type BrowserRecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onresult: ((event: { results: ArrayLike<BrowserRecognitionResult> }) => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export const BROWSER_STT_MAX_DURATION_MS = 60_000;
export const BROWSER_STT_FINAL_RESULT_WAIT_MS = 1000;
const BROWSER_STT_RESTART_DELAY_MS = 100;

export function isWebSpeechSupported(): boolean {
  return getCapabilities().speechRecognition;
}

export function startBrowserSpeechRecognition(
  languageCode: LanguageCode,
  onResult: (transcript: string) => void,
  onError: (reason: string) => void,
  options: BrowserSpeechOptions = {}
): BrowserSpeechHandle {
  const w = globalThis.window as (Window & {
    SpeechRecognition?: new () => BrowserRecognition;
    webkitSpeechRecognition?: new () => BrowserRecognition;
  }) | undefined;
  const Recognition = w?.SpeechRecognition || w?.webkitSpeechRecognition;
  if (!Recognition) {
    options.log?.("sttFailure", { provider: "browser", reason: "unsupported" });
    queueMicrotask(() => onError("unsupported"));
    return { stop() {}, abort() {} };
  }

  activeBrowserRecognition?.abort();
  let recognition: BrowserRecognition;
  try {
    recognition = new Recognition();
  } catch {
    options.log?.("sttFailure", { provider: "browser", reason: "start-failed" });
    queueMicrotask(() => onError("start-failed"));
    return { stop() {}, abort() {} };
  }
  if (typeof recognition.processLocally !== "boolean") {
    options.log?.("sttFailure", { provider: "browser", reason: "local-recognition-unavailable" });
    queueMicrotask(() => onError("local-recognition-unavailable"));
    return { stop() {}, abort() {} };
  }
  recognition.processLocally = true;
  recognition.lang = languageCode;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const startedAt = performance.now();
  const completedSegments: string[] = [];
  let finalSegments: string[] = [];
  let interim = "";
  let speechStartedAt: number | null = null;
  let heardNativeSpeech = false;
  let nativeSpeechActive = false;
  let lastSpeechAt: number | null = null;
  let speechMs = 0;
  let hanging = false;
  let ended = true;
  let settled = false;
  let stopping = false;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;

  const markSpeech = (now: number) => {
    if (lastSpeechAt === null) options.log?.("speechOnset", { provider: "browser" });
    lastSpeechAt = now;
  };

  const endSpeech = (now: number) => {
    if (!nativeSpeechActive || speechStartedAt === null) return;
    speechMs += now - speechStartedAt;
    speechStartedAt = null;
    nativeSpeechActive = false;
    markSpeech(now);
  };

  const finish = (reason?: string, cancelled = false) => {
    if (settled) return;
    settled = true;
    clearInterval(endpointTimer);
    clearTimeout(flushTimer);
    clearTimeout(restartTimer);
    options.onHangover?.(false);
    if (activeBrowserRecognition === handle) activeBrowserRecognition = null;
    if (!ended) {
      try {
        if (recognition.abort) recognition.abort();
        else recognition.stop();
      } catch { /* already closed */ }
    }

    const transcript = [...completedSegments, ...finalSegments].join(" ").trim();
    if (cancelled) {
      options.log?.("drop", { provider: "browser", reason: "cancelled" });
      return;
    }
    if (reason || !transcript) {
      const failure = reason ?? "empty";
      options.log?.("sttFailure", { provider: "browser", reason: failure });
      onError(failure);
    } else {
      options.log?.("sttResult", { provider: "browser", transcriptLength: transcript.length });
      onResult(transcript);
    }
  };

  const endpoint = (reason: "silence" | "no-speech" | "max-duration" | "manual") => {
    if (settled || stopping) return;
    stopping = true;
    options.log?.("endpoint", {
      provider: "browser", reason, audioDurationMs: Math.round(performance.now() - startedAt),
    });
    if (ended || reason === "no-speech") {
      finish(reason === "no-speech" ? "timeout" : undefined);
      return;
    }
    flushTimer = setTimeout(() => finish(), BROWSER_STT_FINAL_RESULT_WAIT_MS);
    try { recognition.stop(); } catch { finish(); }
  };

  const start = () => {
    if (settled || stopping) return;
    try {
      ended = false;
      recognition.start();
    } catch {
      queueMicrotask(() => finish("start-failed"));
    }
  };

  recognition.onspeechstart = () => {
    if (settled || stopping) return;
    const now = performance.now();
    heardNativeSpeech = true;
    nativeSpeechActive = true;
    speechStartedAt ??= now;
    markSpeech(now);
  };
  recognition.onspeechend = () => endSpeech(performance.now());
  recognition.onresult = (event) => {
    if (settled) return;
    const finals: string[] = [];
    const interims: string[] = [];
    for (const result of Array.from(event.results)) {
      const text = result[0]?.transcript.trim();
      if (text) (result.isFinal ? finals : interims).push(text);
    }
    const nextInterim = interims.join(" ");
    if (!heardNativeSpeech &&
      ((nextInterim && nextInterim !== interim) || finals.length > finalSegments.length)) {
      const now = performance.now();
      if (lastSpeechAt !== null && interim) {
        // Estimate speech duration from consecutive interim updates when the
        // platform omits speech start/end events.
        speechMs += Math.min(now - lastSpeechAt, utteranceSilenceMs(0, true));
      }
      markSpeech(now);
    }
    interim = nextInterim;
    finalSegments = finals;
  };
  recognition.onerror = (event) => {
    if (settled || event.error === "no-speech") return;
    finish(event.error);
  };
  recognition.onend = () => {
    ended = true;
    if (settled) return;
    if (stopping) {
      finish();
      return;
    }
    endSpeech(performance.now());
    completedSegments.push(...finalSegments);
    finalSegments = [];
    interim = "";
    heardNativeSpeech = false;
    // Some browsers terminate continuous sessions themselves. Keep the turn
    // open and retain their final results until our silence timer expires.
    restartTimer = setTimeout(start, BROWSER_STT_RESTART_DELAY_MS);
  };

  const endpointTimer = setInterval(() => {
    if (stopping || settled) return;
    const now = performance.now();
    const hasSpeech = lastSpeechAt !== null;
    const inHangover = hasSpeech && !nativeSpeechActive;
    if (inHangover !== hanging) {
      hanging = inHangover;
      options.onHangover?.(hanging);
    }
    if (now - startedAt >= BROWSER_STT_MAX_DURATION_MS) endpoint("max-duration");
    else if (lastSpeechAt !== null && !nativeSpeechActive &&
      now - lastSpeechAt >= utteranceSilenceMs(speechMs, options.followUp)) endpoint("silence");
    else if (!hasSpeech && now - startedAt >=
      (options.noSpeechTimeoutMs ?? VAD_NO_SPEECH_TIMEOUT_MS)) endpoint("no-speech");
  }, VAD_SAMPLE_INTERVAL_MS);

  const handle: BrowserSpeechHandle = {
    stop: () => endpoint("manual"),
    abort: () => finish(undefined, true),
  };
  activeBrowserRecognition = handle;
  options.log?.("captureStart", { provider: "browser" });
  start();
  return handle;
}
