import { LanguageCode } from "./types";
import { getCapabilities } from "./capabilities";
import { VoiceGender, clampSpeechRate } from "./settings";
import {
  SAMPLE_SENTENCES,
  getSarvamSpeakerForGender,
  pickBrowserVoice,
} from "./voices";

let currentAudio: HTMLAudioElement | null = null;
let playbackCancelled = false;
let audioUnlocked = false;
let activeTtsAbort: AbortController | null = null;
let activePlaybackResolve: (() => void) | null = null;
const sampleAudioCache = new Map<string, string[]>();

export interface SpeakResult {
  usedFallback: boolean;
  permanentFallback?: boolean;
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
  speechRate = 1.0
): Promise<{ noDeviceVoice: boolean; genderMismatch: boolean }> {
  if (!getCapabilities().speechSynthesis || playbackCancelled) {
    return { noDeviceVoice: true, genderMismatch: false };
  }

  const existingVoices = window.speechSynthesis.getVoices();
  const voices =
    existingVoices.length > 0 ? existingVoices : await waitForVoices(1500);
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
      .replace(/^\[DEMO MODE\]\s*/i, "")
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
      window.speechSynthesis.resume();
    } catch {
      // ignore resume errors
    }
    window.speechSynthesis.speak(utterance);
  });
}

export async function speakText(
  text: string,
  languageCode: LanguageCode,
  useSarvam: boolean,
  gender: VoiceGender = "female",
  speechRate = 1.0
): Promise<SpeakResult> {
  stopSpeaking();
  playbackCancelled = false;
  const rate = clampSpeechRate(speechRate);

  if (!useSarvam) {
    const res = await speakWithBrowser(text, languageCode, gender, rate);
    return {
      usedFallback: true,
      noDeviceVoice: res.noDeviceVoice,
      genderMismatch: res.genderMismatch,
    };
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

    for (const chunk of data.audios) {
      if (playbackCancelled) break;
      const playRes = await playSingleBase64Wav(chunk);
      if (playRes.blocked) {
        return { usedFallback: false, playbackBlocked: true };
      }
    }
    return { usedFallback: false };
  } catch {
    activeTtsAbort = null;
    if (playbackCancelled) {
      return { usedFallback: false };
    }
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

  const recognition = new Recognition();
  recognition.lang = languageCode;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  let handled = false;
  recognition.onresult = (event) => {
    handled = true;
    const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
    onResult(transcript);
  };
  recognition.onerror = () => {
    if (!handled) {
      handled = true;
      onError("Could not hear clearly. Please try speaking again or type your question.");
    }
  };
  recognition.onend = () => {
    if (!handled) {
      handled = true;
      onResult("");
    }
  };

  recognition.start();
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
  };
}
