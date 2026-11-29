import { LanguageCode } from "./types";

let currentAudio: HTMLAudioElement | null = null;
let playbackCancelled = false;

export interface SpeakResult {
  usedFallback: boolean;
  noDeviceVoice?: boolean;
}

export function stopSpeaking(): void {
  playbackCancelled = true;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

async function playSingleBase64Wav(base64: string): Promise<void> {
  return new Promise((resolve) => {
    if (playbackCancelled) {
      resolve();
      return;
    }
    const audio = new Audio(`data:audio/wav;base64,${base64}`);
    currentAudio = audio;
    audio.onended = () => {
      currentAudio = null;
      resolve();
    };
    audio.onerror = () => {
      currentAudio = null;
      resolve();
    };
    audio.play().catch(() => {
      currentAudio = null;
      resolve();
    });
  });
}

export function speakWithBrowser(
  text: string,
  languageCode: LanguageCode
): Promise<{ noDeviceVoice: boolean }> {
  return new Promise((resolve) => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      playbackCancelled
    ) {
      resolve({ noDeviceVoice: true });
      return;
    }

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = languageCode.split("-")[0].toLowerCase();
    if (voices.length > 0) {
      const hasMatch = voices.some(
        (v) =>
          v.lang.toLowerCase() === languageCode.toLowerCase() ||
          v.lang.toLowerCase().startsWith(`${langPrefix}-`) ||
          v.lang.toLowerCase() === langPrefix
      );
      if (!hasMatch) {
        resolve({ noDeviceVoice: true });
        return;
      }
    }

    const cleaned = text
      .replace(/^\[DEMO MODE\]\s*/i, "")
      .replace(/\*\*/g, "")
      .trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = languageCode;
    utterance.rate = 0.95;
    utterance.onend = () => resolve({ noDeviceVoice: false });
    utterance.onerror = () => resolve({ noDeviceVoice: true });
    window.speechSynthesis.speak(utterance);
  });
}

export async function speakText(
  text: string,
  languageCode: LanguageCode,
  useSarvam: boolean
): Promise<SpeakResult> {
  stopSpeaking();
  playbackCancelled = false;

  if (!useSarvam) {
    const res = await speakWithBrowser(text, languageCode);
    return { usedFallback: true, noDeviceVoice: res.noDeviceVoice };
  }

  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        target_language_code: languageCode,
      }),
    });

    if (!res.ok) {
      const browserRes = await speakWithBrowser(text, languageCode);
      return { usedFallback: true, noDeviceVoice: browserRes.noDeviceVoice };
    }

    const data = (await res.json()) as { audios?: string[] };
    if (!Array.isArray(data.audios) || data.audios.length === 0) {
      const browserRes = await speakWithBrowser(text, languageCode);
      return { usedFallback: true, noDeviceVoice: browserRes.noDeviceVoice };
    }

    for (const chunk of data.audios) {
      if (playbackCancelled) break;
      await playSingleBase64Wav(chunk);
    }
    return { usedFallback: false };
  } catch {
    const browserRes = await speakWithBrowser(text, languageCode);
    return { usedFallback: true, noDeviceVoice: browserRes.noDeviceVoice };
  }
}

export interface BrowserSpeechHandle {
  stop: () => void;
}

export function isWebSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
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
