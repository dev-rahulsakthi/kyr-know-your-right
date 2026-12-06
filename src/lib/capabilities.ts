/**
 * Feature-detection layer for browser audio, speech, and platform capabilities.
 * Uses pure feature detection (never browser sniffing) and caches the result in the browser.
 */

export interface BrowserCapabilities {
  isSecureContext: boolean;
  getUserMedia: boolean;
  audioContext: boolean;
  audioWorklet: boolean;
  speechRecognition: boolean;
  speechSynthesis: boolean;
  wakeLock: boolean;
  webAssembly: boolean;
  indexedDB: boolean;
}

export interface CapabilityWindowLike {
  isSecureContext?: boolean;
  location?: { hostname?: string; protocol?: string };
  navigator?: {
    mediaDevices?: { getUserMedia?: unknown };
    wakeLock?: { request?: unknown };
  };
  AudioContext?: { prototype?: { audioWorklet?: unknown } };
  webkitAudioContext?: { prototype?: { audioWorklet?: unknown } };
  AudioWorkletNode?: unknown;
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
  speechSynthesis?: unknown;
  indexedDB?: unknown;
}

let cachedCapabilities: BrowserCapabilities | null = null;

/**
 * Detects browser capabilities from a window-like object (defaults to globalThis.window).
 */
export function detectCapabilities(
  win?: CapabilityWindowLike
): BrowserCapabilities {
  const target: CapabilityWindowLike | undefined =
    win ?? (typeof window !== "undefined" ? (window as unknown as CapabilityWindowLike) : undefined);

  if (!target) {
    return {
      isSecureContext: false,
      getUserMedia: false,
      audioContext: false,
      audioWorklet: false,
      speechRecognition: false,
      speechSynthesis: false,
      wakeLock: false,
      webAssembly: false,
      indexedDB: false,
    };
  }

  const nav = target.navigator;
  const hostname = target.location?.hostname || "";
  const isLocalhost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]";
  const isSecureContext = Boolean(
    target.isSecureContext || target.location?.protocol === "https:" || isLocalhost
  );

  const AudioCtx = target.AudioContext || target.webkitAudioContext;
  const audioContext = Boolean(AudioCtx);
  const audioWorklet = Boolean(
    audioContext &&
      (typeof target.AudioWorkletNode !== "undefined" ||
        typeof AudioCtx?.prototype?.audioWorklet !== "undefined")
  );

  return {
    isSecureContext,
    getUserMedia: Boolean(
      nav?.mediaDevices && typeof nav.mediaDevices.getUserMedia === "function"
    ),
    audioContext,
    audioWorklet,
    speechRecognition: Boolean(
      target.SpeechRecognition || target.webkitSpeechRecognition
    ),
    speechSynthesis: Boolean(target.speechSynthesis),
    wakeLock: Boolean(
      nav?.wakeLock && typeof nav.wakeLock.request === "function"
    ),
    webAssembly:
      typeof WebAssembly === "object" &&
      typeof WebAssembly.instantiate === "function",
    indexedDB: Boolean(target.indexedDB),
  };
}

/**
 * Returns cached browser capabilities in the browser (computed once).
 */
export function getCapabilities(): BrowserCapabilities {
  if (typeof window === "undefined") {
    return detectCapabilities(undefined);
  }
  if (!cachedCapabilities) {
    cachedCapabilities = detectCapabilities();
  }
  return cachedCapabilities;
}
