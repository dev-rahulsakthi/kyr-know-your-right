import { LanguageCode } from "./types";
import { getCapabilities } from "./capabilities";
import { VoiceGender, clampSpeechRate } from "./settings";
import {
  classifySarvamHttpStatus,
  type SarvamFailureReason,
} from "./sarvam";
import {
  SAMPLE_SENTENCES,
  getSarvamSpeakerForGender,
  pickBrowserVoice,
} from "./voices";

let currentAudio: HTMLAudioElement | null = null;
let playbackCancelled = false;
let speakGeneration = 0;
let audioUnlocked = false;
let activeTtsAbort: AbortController | null = null;
let activePlaybackResolve: (() => void) | null = null;
let activeBrowserRecognition: { stop: () => void } | null = null;
const spokenMessageIds = new Set<string>();
const sampleAudioCache = new Map<string, string[]>();

export function resetSpokenMessageDedupe(): void {
  spokenMessageIds.clear();
}

export interface SpeakResult {
  usedFallback: boolean;
  permanentFallback?: boolean;
  sarvamErrorReason?: SarvamFailureReason;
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
  const voices =
    existingVoices.length > 0 ? existingVoices : await waitForVoices(1500);
  if (
    playbackCancelled ||
    (expectedGen !== undefined && expectedGen !== speakGeneration)
  ) {
    return { noDeviceVoice: false, genderMismatch: false };
  }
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

async function fetchSarvamTtsChunks(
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
        speaker: getSarvamSpeakerForGender(gender),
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
  useSarvam: boolean,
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

  if (!useSarvam) {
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
    }> = fetchSarvamTtsChunks(sentences[0], languageCode, gender, rate);

    for (let idx = 0; idx < sentences.length; idx++) {
      const fetched = await pendingFetch;
      if (playbackCancelled || myGen !== speakGeneration) {
        return { usedFallback: false };
      }

      if (!fetched.ok || !fetched.audios) {
        if (firstAudioFired) {
          return { usedFallback: false, sarvamErrorReason: fetched.reason };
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
          sarvamErrorReason: fetched.reason,
          noDeviceVoice: browserRes.noDeviceVoice,
          genderMismatch: browserRes.genderMismatch,
        };
      }

      if (idx + 1 < sentences.length && !playbackCancelled && myGen === speakGeneration) {
        pendingFetch = fetchSarvamTtsChunks(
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
 * caching Sarvam WAV chunks in memory per language+gender+rate to save credits.
 */
export async function playSampleVoice(
  languageCode: LanguageCode,
  useSarvam: boolean,
  gender: VoiceGender,
  speechRate = 1.0
): Promise<SpeakResult> {
  stopSpeaking();
  playbackCancelled = false;
  const rate = clampSpeechRate(speechRate);
  const text = SAMPLE_SENTENCES[languageCode] || SAMPLE_SENTENCES["en-IN"];

  if (!useSarvam) {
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
        speaker: getSarvamSpeakerForGender(gender),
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
}

export function isWebSpeechSupported(): boolean {
  return getCapabilities().speechRecognition;
}

export function startBrowserSpeechRecognition(
  languageCode: LanguageCode,
  onResult: (transcript: string) => void,
  onError: (msg: string) => void
): BrowserSpeechHandle {
  const w = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };

  const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Recognition) {
    onError("Voice recognition is not supported in this browser. Please type your question.");
    return { stop: () => {} };
  }

  if (activeBrowserRecognition) {
    try {
      activeBrowserRecognition.stop();
    } catch {
      // ignore
    }
    activeBrowserRecognition = null;
  }

  const recognition = new Recognition();
  recognition.lang = languageCode;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  let handled = false;
  recognition.onresult = (event) => {
    handled = true;
    activeBrowserRecognition = null;
    const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
    onResult(transcript);
  };
  recognition.onerror = () => {
    if (!handled) {
      handled = true;
      activeBrowserRecognition = null;
      onError("Could not hear clearly. Please try speaking again or type your question.");
    }
  };
  recognition.onend = () => {
    if (!handled) {
      handled = true;
      activeBrowserRecognition = null;
      onResult("");
    }
  };

  const handle: BrowserSpeechHandle = {
    stop: () => {
      if (activeBrowserRecognition === handle) {
        activeBrowserRecognition = null;
      }
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
  };
  activeBrowserRecognition = handle;
  recognition.start();
  return handle;
}
