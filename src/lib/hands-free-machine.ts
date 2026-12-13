import {
  MAX_RECORDING_SECONDS,
  MIN_WAV_BYTES,
  MediaRecorderVadHandle,
  MediaRecorderVadOptions,
  playWakeChime,
  startMediaRecorderVadCapture,
} from "./audio-recorder";
import { LanguageCode } from "./types";
import {
  RecognitionFactory,
  WAKE_PHRASES,
  WakeWordController,
  WakeWordMatchContext,
  createWakeWordController,
  filterHandsFreeTranscript,
} from "./wake-word";
import {
  WakeEngineTier,
  createPorcupineWakeController,
} from "./wake-engine";

export type HandsFreeState =
  | "OFF"
  | "WAITING_FOR_WAKE"
  | "WAKE_HEARD"
  | "RECORDING"
  | "SENDING"
  | "SPEAKING"
  | "FOLLOW_UP"
  | "PAUSED";

export type HandsFreePauseReason =
  | "tab-hidden"
  | "network"
  | "mic-busy"
  | "mic-blocked"
  | null;

export interface HandsFreeDebugInfo {
  state: HandsFreeState;
  lastEvent: string;
  volumeLevel: number;
  lastError: string | null;
  sampleRate: number | null;
  noiseFloor: number | null;
  threshold: number | null;
  wakeEngine: WakeEngineTier;
  wakeReady?: boolean;
  restartCount?: number;
  lastTranscript?: string | null;
  lastConfidence?: number | null;
}

export interface HandsFreeSnapshot {
  state: HandsFreeState;
  enabled: boolean;
  pauseReason: HandsFreePauseReason;
  statusMessage: string | null;
  permissionHint: string | null;
  secondsElapsed: number;
  maxSeconds: number;
  debug: HandsFreeDebugInfo;
}

export const HANDOVER_PRE_RECORD_MS = 0;
export const HANDOVER_POST_SPEAK_MS = 500;
export const FOLLOW_UP_SECONDS = 10;
export const MAX_CONSECUTIVE_EMPTY_CAPTURES = 2;

export interface HandsFreeSendResult {
  ok: boolean;
  reply?: string;
  replyLanguage?: LanguageCode;
  filterRejected?: boolean;
  continueFollowUp?: boolean;
}

export interface HandsFreeMachineDeps {
  getLanguageCode: () => LanguageCode;
  getDeviceId?: () => string | null;
  isHeadsetActive?: () => boolean;
  onNearZeroSilence?: () => void;
  getWakeEngineTier?: () => WakeEngineTier;
  picovoiceAccessKey?: string;
  sendAudio: (wavBlob: Blob) => Promise<HandsFreeSendResult>;
  sendTextQuestion: (transcript: string) => Promise<HandsFreeSendResult>;
  speakReply: (text: string, replyLanguage?: LanguageCode) => Promise<void>;
  onSnapshot: (snapshot: HandsFreeSnapshot) => void;
  // Injectable dependencies for unit testing
  createWakeController?: Parameters<typeof createWakeWordController>[0] extends infer O
    ? (opts: O) => WakeWordController
    : never;
  recognitionFactory?: RecognitionFactory;
  startRecorder?: (
    options: MediaRecorderVadOptions
  ) => Promise<MediaRecorderVadHandle>;
  playChime?: () => Promise<void>;
  requestBrowserSpeech?: (
    lang: LanguageCode,
    timeoutMs: number
  ) => Promise<string>;
  checkMicPermission?: () => Promise<"granted" | "denied" | "prompt" | "unknown">;
  acquireWakeLock?: () => Promise<void>;
  releaseWakeLock?: () => Promise<void>;
  onWakeDing?: () => void;
  onWakePrompt?: () => Promise<string | null>;
  preRecordDelayMs?: number;
  postSpeakDelayMs?: number;
  followUpSeconds?: number;
}

function defaultBrowserSpeechFallback(
  lang: LanguageCode,
  timeoutMs: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      resolve("");
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        abort?: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        abort?: () => void;
        stop: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      reject(new Error("SpeechRecognition unsupported"));
      return;
    }

    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = lang;
    rec.maxAlternatives = 1;

    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };

    const timer = setTimeout(() => {
      try {
        rec.abort ? rec.abort() : rec.stop();
      } catch {
        // ignore
      }
      finish("");
    }, timeoutMs);

    rec.onresult = (e) => {
      const t = e.results?.[0]?.[0]?.transcript?.trim() || "";
      finish(t);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error("not-allowed"));
        }
        return;
      }
      finish("");
    };
    rec.onend = () => finish("");

    try {
      rec.start();
    } catch {
      finish("");
    }
  });
}

async function defaultCheckMicPermission(): Promise<
  "granted" | "denied" | "prompt" | "unknown"
> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.permissions &&
      typeof navigator.permissions.query === "function"
    ) {
      const status = await navigator.permissions.query({
        name: "microphone" as PermissionName,
      });
      return status.state;
    }
  } catch {
    // Safari/older browsers may reject microphone permission query
  }
  return "unknown";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBusyMicError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name || "";
  const msg = (err as { message?: string }).message || "";
  return (
    name === "NotReadableError" ||
    name === "TrackStartError" ||
    /notreadable|could not start audio source|device in use/i.test(msg)
  );
}

function isBlockedMicError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name || "";
  const msg = (err as { message?: string }).message || "";
  return (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /not-allowed|permission denied/i.test(msg)
  );
}

export type VoiceUiState = "idle" | "listening" | "thinking" | "speaking";

/**
 * Merges manual voice state and hands-free state into a single UI state
 * used by the voice orb, waveform bars, and status pill.
 */
export function deriveVoiceUiState(
  manualState: VoiceUiState,
  handsFreeState: HandsFreeState
): VoiceUiState {
  if (manualState !== "idle") {
    return manualState;
  }
  if (handsFreeState === "RECORDING" || handsFreeState === "FOLLOW_UP") {
    return "listening";
  }
  if (handsFreeState === "SENDING") {
    return "thinking";
  }
  if (handsFreeState === "SPEAKING") {
    return "speaking";
  }
  return "idle";
}

export interface HandsFreeMachine {
  turnOn: () => void;
  turnOff: (reasonMsg?: string, hint?: string | null) => Promise<void>;
  resume: () => Promise<void>;
  stopRecording: () => Promise<void>;
  restartForDeviceChange: (customMessage?: string) => Promise<void>;
  handleVisibilityChange: (hidden: boolean) => Promise<void>;
  pauseForManualMic: () => Promise<void>;
  resumeAfterManualMic: () => void;
  cancelSpeakingToWaiting: () => void;
  cancelActiveTurnToWaiting: () => Promise<void>;
  getSnapshot: () => HandsFreeSnapshot;
}

/**
 * Creates the explicit Hands-free state machine:
 * OFF <-> WAITING_FOR_WAKE -> WAKE_HEARD -> RECORDING -> SENDING -> SPEAKING -> FOLLOW_UP -> WAITING_FOR_WAKE (+ PAUSED).
 * Ensures only one recognizer or recorder is ever active at a time.
 */
export function createHandsFreeMachine(
  deps: HandsFreeMachineDeps
): HandsFreeMachine {
  const preRecordDelayMs = deps.preRecordDelayMs ?? HANDOVER_PRE_RECORD_MS;
  const postSpeakDelayMs = deps.postSpeakDelayMs ?? HANDOVER_POST_SPEAK_MS;
  const followUpSeconds = deps.followUpSeconds ?? FOLLOW_UP_SECONDS;
  const startRecorder = deps.startRecorder ?? startMediaRecorderVadCapture;
  const playChime = deps.playChime ?? playWakeChime;
  const requestBrowserSpeech =
    deps.requestBrowserSpeech ?? defaultBrowserSpeechFallback;
  const checkMicPermission =
    deps.checkMicPermission ?? defaultCheckMicPermission;

  let state: HandsFreeState = "OFF";
  let pauseReason: HandsFreePauseReason = null;
  let statusMessage: string | null = null;
  let permissionHint: string | null = null;
  let secondsElapsed = 0;
  let lastEvent = "init";
  let volumeLevel = 0;
  let lastError: string | null = null;
  let sampleRate: number | null = null;
  let noiseFloor: number | null = null;
  let threshold: number | null = null;
  let activeWakeEngine: WakeEngineTier =
    deps.getWakeEngineTier?.() ?? "speech-recognition";

  let generation = 0;
  let pendingCleanup: Promise<void> | null = null;
  let consecutiveEmptyCaptures = 0;
  let wakeController: WakeWordController | null = null;
  let wakeReady = false;
  let restartCount = 0;
  let lastTranscript: string | null = null;
  let lastConfidence: number | null = null;
  let activeRecorder: MediaRecorderVadHandle | null = null;
  let manualMicPaused = false;

  const emit = () => {
    deps.onSnapshot({
      state,
      enabled: state !== "OFF",
      pauseReason,
      statusMessage,
      permissionHint,
      secondsElapsed,
      maxSeconds: MAX_RECORDING_SECONDS,
      debug: {
        state,
        lastEvent,
        volumeLevel: Number(volumeLevel.toFixed(3)),
        lastError,
        sampleRate,
        noiseFloor: noiseFloor !== null ? Number(noiseFloor.toFixed(4)) : null,
        threshold: threshold !== null ? Number(threshold.toFixed(4)) : null,
        wakeEngine: activeWakeEngine,
        wakeReady,
        restartCount,
        lastTranscript,
        lastConfidence,
      },
    });
  };

  const stopWake = async (useAbort: boolean) => {
    wakeReady = false;
    const ctrl = wakeController;
    wakeController = null;
    if (!ctrl) return;
    if (useAbort) {
      await ctrl.abortAndWaitForEnd(600);
    } else {
      ctrl.stop();
    }
  };

  const stopRecorderIfAny = async () => {
    const rec = activeRecorder;
    activeRecorder = null;
    if (rec) {
      await rec.abort();
    }
    volumeLevel = 0;
  };

  const enterWaiting = (keepStatusMessage = false) => {
    if (state === "OFF" || manualMicPaused) return;
    const gen = ++generation;
    state = "WAITING_FOR_WAKE";
    pauseReason = null;
    secondsElapsed = 0;
    volumeLevel = 0;
    if (!keepStatusMessage) {
      statusMessage = "Starting...";
      permissionHint = null;
    }
    wakeReady = false;

    const tier = deps.getWakeEngineTier?.() ?? "speech-recognition";
    activeWakeEngine = tier;

    let ctrl: WakeWordController;
    if (
      !deps.createWakeController &&
      (tier === "porcupine-worker" || tier === "porcupine-main") &&
      deps.picovoiceAccessKey
    ) {
      ctrl = createPorcupineWakeController({
        accessKey: deps.picovoiceAccessKey,
        useWorker: tier === "porcupine-worker",
        getDeviceId: deps.getDeviceId,
        isSpeaking: () => state === "SPEAKING",
        onEvent: (ev) => {
          if (gen !== generation) return;
          lastEvent = ev;
          emit();
        },
        onWake: () => {
          if (gen !== generation || state !== "WAITING_FOR_WAKE") return;
          void handleWakeHeard(gen);
        },
        onError: (msg) => {
          if (gen !== generation) return;
          lastError = msg;
          state = "PAUSED";
          pauseReason = "mic-busy";
          statusMessage = msg;
          emit();
        },
      });
    } else {
      const mkWake = deps.createWakeController ?? createWakeWordController;
      ctrl = mkWake({
        recognitionFactory: deps.recognitionFactory,
        lang: deps.getLanguageCode(),
        isSpeaking: () => state === "SPEAKING",
        onReady: () => {
          if (gen !== generation) return;
          wakeReady = true;
          if (state === "WAITING_FOR_WAKE") {
            statusMessage = "Waiting for 'Hey Kural'";
          }
          emit();
        },
        onNotReady: () => {
          if (gen !== generation) return;
          wakeReady = false;
          if (state === "WAITING_FOR_WAKE") {
            statusMessage = "Starting...";
          }
          emit();
        },
        debugLog: (entry) => {
          if (gen !== generation) return;
          if (entry.type === "start") {
            restartCount += 1;
          }
          if (entry.rawTranscript) {
            lastTranscript = entry.rawTranscript;
          }
          if (typeof entry.confidence === "number") {
            lastConfidence = Number(entry.confidence.toFixed(2));
          }
          if (entry.error) {
            lastError = entry.error;
          }
          emit();
        },
        onEvent: (ev) => {
          if (gen !== generation) return;
          lastEvent = ev;
          if (ev === "idle-restart") {
            restartCount += 1;
          }
          emit();
        },
        onWake: (_matchedPhrase, wakeCtx) => {
          if (gen !== generation || state !== "WAITING_FOR_WAKE") return;
          void handleWakeHeard(gen, wakeCtx);
        },
        onPermissionDenied: (msg) => {
          if (gen !== generation) return;
          lastError = msg;
          wakeReady = false;
          state = "PAUSED";
          pauseReason = "mic-blocked";
          statusMessage = "Mic blocked. Tap to fix";
          permissionHint = "Allow the microphone in the browser's site settings";
          emit();
        },
        onAudioCaptureError: (msg) => {
          if (gen !== generation) return;
          lastError = msg;
          state = "PAUSED";
          pauseReason = "mic-busy";
          statusMessage = msg;
          emit();
        },
        onNetworkPaused: (msg) => {
          if (gen !== generation) return;
          lastError = msg;
          state = "PAUSED";
          pauseReason = "network";
          statusMessage = msg;
          emit();
        },
      });
    }

    wakeController = ctrl;
    emit();
    ctrl.start();
  };

  const handleWakeHeard = async (
    wakeGen: number,
    wakeCtx?: WakeWordMatchContext
  ) => {
    if (wakeGen !== generation || state !== "WAITING_FOR_WAKE") return;
    const gen = ++generation;
    state = "WAKE_HEARD";
    statusMessage = "Heard 'Hey Kural'";
    permissionHint = null;
    emit();
    deps.onWakeDing?.();

    // Handover step (a): abort recognizer, wait for its "end" event, then start recorder immediately
    // Play chime in parallel so it never eats the first 150-250ms of the user's question
    void playChime();
    await stopWake(true);
    if (gen !== generation || state !== "WAKE_HEARD") return;

    if (preRecordDelayMs > 0) {
      await sleep(preRecordDelayMs);
      if (gen !== generation || state !== "WAKE_HEARD") return;
    }

    let promptText: string | null = null;
    if (deps.onWakePrompt) {
      promptText = await deps.onWakePrompt();
      if (gen !== generation || state !== "WAKE_HEARD") return;
      if (promptText) {
        state = "SPEAKING";
        statusMessage = "Speaking...";
        emit();
        await deps.speakReply(promptText);
        if (gen !== generation) return;
      }
    }

    if (!promptText && wakeCtx?.isFinal && wakeCtx.transcript) {
      const filtered = filterHandsFreeTranscript(
        wakeCtx.transcript,
        WAKE_PHRASES
      );
      if (filtered.accepted && filtered.cleaned) {
        consecutiveEmptyCaptures = 0;
        await sendAndSpeakText(filtered.cleaned, gen);
        return;
      }
    }

    await startCapture(false, gen);
  };

  const startCapture = async (isFollowUp: boolean, expectedGen: number) => {
    if (expectedGen !== generation) return;
    const gen = ++generation;
    state = isFollowUp ? "FOLLOW_UP" : "RECORDING";
    secondsElapsed = 0;
    statusMessage = isFollowUp
      ? "Listening for follow-up..."
      : "Listening... speak now";
    emit();

    // If capture failed twice in a row, fall back to browser non-continuous SpeechRecognition
    if (consecutiveEmptyCaptures >= MAX_CONSECUTIVE_EMPTY_CAPTURES) {
      statusMessage = "Using browser voice for this question";
      emit();
      try {
        const transcript = await requestBrowserSpeech(
          deps.getLanguageCode(),
          (isFollowUp ? followUpSeconds : 6) * 1000
        );
        if (gen !== generation) return;
        if (!transcript) {
          if (!isFollowUp) {
            statusMessage =
              "I did not hear a question. Say 'Hey Kural' and ask again.";
          }
          await sleep(postSpeakDelayMs);
          if (gen !== generation) return;
          enterWaiting(!isFollowUp);
          return;
        }
        consecutiveEmptyCaptures = 0;
        await sendAndSpeakText(transcript, gen);
      } catch (err) {
        if (gen !== generation) return;
        if (isBlockedMicError(err)) {
          lastError = "Microphone is blocked";
          await turnOff(
            "Microphone permission was denied. Hands-free mode turned off.",
            "Allow the microphone in the browser's site settings"
          );
          return;
        }
        enterWaiting(false);
      }
      return;
    }

    // Handover steps (b)-(f): fresh getUserMedia + MediaRecorder(250ms) + AnalyserNode VAD
    try {
      const handle = await startRecorder({
        deviceId: deps.getDeviceId?.() ?? null,
        noSpeechTimeoutMs: (isFollowUp ? followUpSeconds : 6) * 1000,
        ...(isFollowUp ? { ignoreInitialMs: 150, minSpeechMs: 80 } : {}),
        onDeviceFallback: (msg) => {
          if (gen !== generation) return;
          statusMessage = msg;
          emit();
        },
        onNearZeroSilence: () => {
          if (gen !== generation) return;
          deps.onNearZeroSilence?.();
        },
        onCalibration: (info) => {
          if (gen !== generation) return;
          sampleRate = info.sampleRate;
          noiseFloor = info.noiseFloor;
          threshold = info.threshold;
          emit();
        },
        onVolume: (rms) => {
          if (gen !== generation) return;
          volumeLevel = rms;
          emit();
        },
        onTick: (sec) => {
          if (gen !== generation) return;
          secondsElapsed = sec;
          emit();
        },
        onComplete: (result) => {
          if (gen !== generation) return;
          activeRecorder = null;
          volumeLevel = 0;

          const isEmpty =
            result.reason === "no-speech" ||
            result.reason === "aborted" ||
            !result.speechDetected ||
            result.wavBlob.size < MIN_WAV_BYTES;

          if (isEmpty) {
            if (result.reason === "aborted") return;
            consecutiveEmptyCaptures += 1;
            if (!isFollowUp) {
              statusMessage =
                "I did not hear a question. Say 'Hey Kural' and ask again.";
            } else {
              statusMessage = "Waiting for 'Hey Kural'";
            }
            void sleep(postSpeakDelayMs).then(() => {
              if (gen === generation) {
                enterWaiting(!isFollowUp);
              }
            });
            return;
          }

          consecutiveEmptyCaptures = 0;
          void sendAndSpeakAudio(result.wavBlob, gen);
        },
      });
      if (gen !== generation) {
        await handle.abort();
        return;
      }
      activeRecorder = handle;
    } catch (err) {
      if (gen !== generation) return;
      if (isBlockedMicError(err)) {
        lastError = "Microphone is blocked";
        await turnOff(
          "Microphone permission was denied. Hands-free mode turned off.",
          "Allow the microphone in the browser's site settings"
        );
      } else if (isBusyMicError(err)) {
        const msg =
          "Another app (for example Zoom or Teams) may be using your microphone. Close it and try again.";
        lastError = msg;
        state = "PAUSED";
        pauseReason = "mic-busy";
        statusMessage = msg;
        emit();
      } else {
        const msg = "Could not access microphone.";
        lastError = msg;
        state = "PAUSED";
        pauseReason = "mic-busy";
        statusMessage = msg;
        emit();
      }
    }
  };

  const sendAndSpeakAudio = async (wavBlob: Blob, expectedGen: number) => {
    if (expectedGen !== generation) return;
    const gen = ++generation;
    state = "SENDING";
    statusMessage = "Thinking...";
    emit();

    const res = await deps.sendAudio(wavBlob);
    if (gen !== generation) return;

    if (!res.ok || !res.reply) {
      if (res.filterRejected) {
        statusMessage = "I did not catch a question. Please try again.";
      }
      await sleep(postSpeakDelayMs);
      if (gen !== generation) return;
      enterWaiting(Boolean(res.filterRejected));
      return;
    }

    await speakAndFollowUp(
      res.reply,
      gen,
      res.replyLanguage,
      res.continueFollowUp ?? true
    );
  };

  const sendAndSpeakText = async (transcript: string, expectedGen: number) => {
    if (expectedGen !== generation || state === "SPEAKING") return;
    const gen = ++generation;
    state = "SENDING";
    statusMessage = "Thinking...";
    emit();

    const res = await deps.sendTextQuestion(transcript);
    if (gen !== generation) return;

    if (!res.ok || !res.reply) {
      if (res.filterRejected) {
        statusMessage = "I did not catch a question. Please try again.";
      }
      await sleep(postSpeakDelayMs);
      if (gen !== generation) return;
      enterWaiting(Boolean(res.filterRejected));
      return;
    }

    await speakAndFollowUp(
      res.reply,
      gen,
      res.replyLanguage,
      res.continueFollowUp ?? true
    );
  };

  const speakAndFollowUp = async (
    reply: string,
    expectedGen: number,
    replyLanguage?: LanguageCode,
    continueFollowUp = true
  ) => {
    if (expectedGen !== generation) return;
    const gen = ++generation;
    state = "SPEAKING";
    statusMessage = "Speaking...";
    emit();

    await deps.speakReply(reply, replyLanguage);
    if (gen !== generation) return;

    // Wait after speech ends before reopening mic/follow-up (shorter when wired/BT headset is active)
    const resumeDelay = deps.isHeadsetActive?.()
      ? Math.min(postSpeakDelayMs, 120)
      : postSpeakDelayMs;
    await sleep(resumeDelay);
    if (gen !== generation) return;

    if (!continueFollowUp) {
      enterWaiting(false);
      return;
    }

    await startCapture(true, gen);
  };

  const turnOn = () => {
    if (state !== "OFF") return;
    state = "WAITING_FOR_WAKE";
    lastError = null;
    permissionHint = null;
    consecutiveEmptyCaptures = 0;
    manualMicPaused = false;
    void deps.acquireWakeLock?.();
    if (pendingCleanup) {
      statusMessage = "Waiting for 'Hey Kural'";
      emit();
      const waitGen = generation;
      void pendingCleanup.then(() => {
        if (
          waitGen === generation &&
          state === "WAITING_FOR_WAKE" &&
          !wakeController
        ) {
          enterWaiting(false);
        }
      });
      return;
    }
    enterWaiting(false);
  };

  const turnOff = async (reasonMsg?: string, hint: string | null = null) => {
    ++generation;
    state = "OFF";
    pauseReason = null;
    statusMessage = reasonMsg ?? null;
    permissionHint = hint;
    secondsElapsed = 0;
    manualMicPaused = false;
    const cleanup = (async () => {
      await stopWake(true);
      await stopRecorderIfAny();
      await deps.releaseWakeLock?.();
    })();
    pendingCleanup = cleanup;
    try {
      await cleanup;
    } finally {
      if (pendingCleanup === cleanup) {
        pendingCleanup = null;
      }
    }
    emit();
  };

  const resume = async () => {
    if (state !== "PAUSED") return;
    lastError = null;
    permissionHint = null;
    const perm = await checkMicPermission();
    if (perm === "denied") {
      lastError = "Microphone is blocked";
      state = "PAUSED";
      pauseReason = "mic-blocked";
      statusMessage = "Microphone is blocked";
      permissionHint = "Allow the microphone in the browser's site settings";
      emit();
      return;
    }
    void deps.acquireWakeLock?.();
    enterWaiting(false);
  };

  const handleVisibilityChange = async (hidden: boolean) => {
    if (state === "OFF") return;
    if (hidden) {
      // Only pause when idle waiting for the wake word. If the user already
      // activated "Hey Kural" and is actively listening/recording, sending,
      // or speaking, keep the active turn running so switching browser tabs
      // does not cut off their speech.
      if (state !== "WAITING_FOR_WAKE") {
        return;
      }
      ++generation;
      state = "PAUSED";
      pauseReason = "tab-hidden";
      statusMessage = "Hands-free paused";
      await stopWake(false);
      await stopRecorderIfAny();
      await deps.releaseWakeLock?.();
      emit();
      return;
    }

    if (state === "PAUSED" && pauseReason === "tab-hidden") {
      await resume();
    }
  };

  const pauseForManualMic = async () => {
    if (state === "OFF") return;
    manualMicPaused = true;
    ++generation;
    await stopWake(true);
    await stopRecorderIfAny();
    emit();
  };

  const resumeAfterManualMic = () => {
    if (state === "OFF") return;
    manualMicPaused = false;
    enterWaiting(false);
  };

  const cancelSpeakingToWaiting = () => {
    if (state !== "SPEAKING") return;
    ++generation;
    lastError = null;
    enterWaiting(false);
  };

  const cancelActiveTurnToWaiting = async () => {
    if (
      state === "OFF" ||
      state === "WAITING_FOR_WAKE" ||
      state === "PAUSED"
    ) {
      return;
    }
    ++generation;
    lastError = null;
    consecutiveEmptyCaptures = 0;
    await stopRecorderIfAny();
    enterWaiting(false);
  };

  const stopRecording = async () => {
    if (
      (state !== "RECORDING" && state !== "FOLLOW_UP") ||
      !activeRecorder
    ) {
      return;
    }
    const rec = activeRecorder;
    activeRecorder = null;
    await rec.stop();
  };

  const restartForDeviceChange = async (customMessage?: string) => {
    if (state === "OFF" || state === "PAUSED" || manualMicPaused) return;
    const gen = ++generation;
    statusMessage = customMessage || "Microphone changed, restarting";
    emit();
    await stopWake(true);
    await stopRecorderIfAny();
    await sleep(250);
    if (gen !== generation || manualMicPaused) return;
    enterWaiting(true);
  };

  return {
    turnOn,
    turnOff,
    resume,
    stopRecording,
    restartForDeviceChange,
    handleVisibilityChange,
    pauseForManualMic,
    resumeAfterManualMic,
    cancelSpeakingToWaiting,
    cancelActiveTurnToWaiting,
    getSnapshot: () => ({
      state,
      enabled: state !== "OFF",
      pauseReason,
      statusMessage,
      permissionHint,
      secondsElapsed,
      maxSeconds: MAX_RECORDING_SECONDS,
      debug: {
        state,
        lastEvent,
        volumeLevel: Number(volumeLevel.toFixed(3)),
        lastError,
        sampleRate,
        noiseFloor: noiseFloor !== null ? Number(noiseFloor.toFixed(4)) : null,
        threshold: threshold !== null ? Number(threshold.toFixed(4)) : null,
        wakeEngine: activeWakeEngine,
      },
    }),
  };
}
