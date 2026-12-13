"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  HandsFreeMachine,
  HandsFreeMachineDeps,
  HandsFreeSnapshot,
  createHandsFreeMachine,
} from "@/lib/hands-free-machine";
import { MAX_RECORDING_SECONDS } from "@/lib/audio-recorder";
import { getCapabilities } from "@/lib/capabilities";
import { WakeEngineTier } from "@/lib/wake-engine";
import { LanguageCode } from "@/lib/types";

export interface UseHandsFreeOptions {
  languageCode: LanguageCode;
  deviceId?: string | null;
  isHeadsetActive?: boolean;
  onNearZeroSilence?: () => void;
  wakeEngineTier?: WakeEngineTier;
  picovoiceAccessKey?: string;
  sendAudio: HandsFreeMachineDeps["sendAudio"];
  sendTextQuestion: HandsFreeMachineDeps["sendTextQuestion"];
  speakReply: (text: string, replyLanguage?: LanguageCode) => Promise<void>;
  onWakeDing?: () => void;
  onWakePrompt?: () => Promise<string | null>;
}

const INITIAL_SNAPSHOT: HandsFreeSnapshot = {
  state: "OFF",
  enabled: false,
  pauseReason: null,
  statusMessage: null,
  permissionHint: null,
  secondsElapsed: 0,
  maxSeconds: MAX_RECORDING_SECONDS,
  debug: {
    state: "OFF",
    lastEvent: "init",
    volumeLevel: 0,
    lastError: null,
    sampleRate: null,
    noiseFloor: null,
    threshold: null,
    wakeEngine: "speech-recognition",
    wakeReady: false,
    restartCount: 0,
    lastTranscript: null,
    lastConfidence: null,
  },
};

/**
 * React hook wrapping the explicit Hands-free state machine:
 * OFF / WAITING_FOR_WAKE -> WAKE_HEARD -> RECORDING -> SENDING -> SPEAKING -> FOLLOW_UP -> WAITING_FOR_WAKE (+ PAUSED).
 */
export function useHandsFree({
  languageCode,
  deviceId = null,
  isHeadsetActive = false,
  onNearZeroSilence,
  wakeEngineTier = "speech-recognition",
  picovoiceAccessKey,
  sendAudio,
  sendTextQuestion,
  speakReply,
  onWakeDing,
  onWakePrompt,
}: UseHandsFreeOptions) {
  const [snapshot, setSnapshot] = useState<HandsFreeSnapshot>(INITIAL_SNAPSHOT);

  const langRef = useRef(languageCode);
  const deviceIdRef = useRef(deviceId);
  const headsetRef = useRef(isHeadsetActive);
  const onNearZeroSilenceRef = useRef(onNearZeroSilence);
  const tierRef = useRef<WakeEngineTier>(wakeEngineTier);
  const sendAudioRef = useRef(sendAudio);
  const sendTextRef = useRef(sendTextQuestion);
  const speakRef = useRef(speakReply);
  const onWakePromptRef = useRef(onWakePrompt);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const machineRef = useRef<HandsFreeMachine | null>(null);

  useEffect(() => {
    langRef.current = languageCode;
  }, [languageCode]);

  useEffect(() => {
    deviceIdRef.current = deviceId;
  }, [deviceId]);

  useEffect(() => {
    headsetRef.current = isHeadsetActive;
  }, [isHeadsetActive]);

  useEffect(() => {
    onNearZeroSilenceRef.current = onNearZeroSilence;
  }, [onNearZeroSilence]);

  useEffect(() => {
    tierRef.current = wakeEngineTier;
  }, [wakeEngineTier]);

  useEffect(() => {
    sendAudioRef.current = sendAudio;
  }, [sendAudio]);

  useEffect(() => {
    sendTextRef.current = sendTextQuestion;
  }, [sendTextQuestion]);

  useEffect(() => {
    speakRef.current = speakReply;
  }, [speakReply]);

  useEffect(() => {
    onWakePromptRef.current = onWakePrompt;
  }, [onWakePrompt]);

  const acquireWakeLock = useCallback(async () => {
    if (!getCapabilities().wakeLock) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: "screen") => Promise<{ release: () => Promise<void> }>;
        };
      };
      if (nav.wakeLock && !wakeLockRef.current && !document.hidden) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // Ignore if Screen Wake Lock is unsupported or denied
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (!wakeLockRef.current) return;
    try {
      await wakeLockRef.current.release();
    } catch {
      // ignore
    } finally {
      wakeLockRef.current = null;
    }
  }, []);

  if (!machineRef.current) {
    machineRef.current = createHandsFreeMachine({
      getLanguageCode: () => langRef.current,
      getDeviceId: () => deviceIdRef.current,
      isHeadsetActive: () => headsetRef.current,
      onNearZeroSilence: () => onNearZeroSilenceRef.current?.(),
      getWakeEngineTier: () => tierRef.current,
      picovoiceAccessKey,
      sendAudio: (blob, turn, signal, followUp) => sendAudioRef.current(blob, turn, signal, followUp),
      sendTextQuestion: (text, followUp) => sendTextRef.current(text, followUp),
      speakReply: (text, replyLanguage) => speakRef.current(text, replyLanguage),
      onWakeDing: () => onWakeDing?.(),
      onWakePrompt: async () =>
        onWakePromptRef.current ? await onWakePromptRef.current() : null,
      onSnapshot: (next) => setSnapshot(next),
      acquireWakeLock,
      releaseWakeLock,
    });
  }

  useEffect(() => {
    const onVisibilityChange = () => {
      void machineRef.current?.handleVisibilityChange(document.hidden);
    };
    const onFreeze = () => {
      void machineRef.current?.handleVisibilityChange(true);
    };
    const onResume = () => {
      void machineRef.current?.handleVisibilityChange(false);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("freeze", onFreeze);
    document.addEventListener("resume", onResume);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("freeze", onFreeze);
      document.removeEventListener("resume", onResume);
    };
  }, []);

  useEffect(() => {
    return () => {
      void machineRef.current?.turnOff();
    };
  }, []);

  const turnOn = useCallback(() => {
    machineRef.current?.turnOn();
  }, []);

  const turnOff = useCallback(async () => {
    await machineRef.current?.turnOff();
  }, []);

  const resume = useCallback(async () => {
    await machineRef.current?.resume();
  }, []);

  const pauseForManualMic = useCallback(async () => {
    await machineRef.current?.pauseForManualMic();
  }, []);

  const resumeAfterManualMic = useCallback(() => {
    machineRef.current?.resumeAfterManualMic();
  }, []);

  const cancelSpeakingToWaiting = useCallback(() => {
    machineRef.current?.cancelSpeakingToWaiting();
  }, []);

  const cancelActiveTurnToWaiting = useCallback(async () => {
    await machineRef.current?.cancelActiveTurnToWaiting();
  }, []);

  const stopRecording = useCallback(async () => {
    await machineRef.current?.stopRecording();
  }, []);

  const restartForDeviceChange = useCallback(async (customMessage?: string) => {
    await machineRef.current?.restartForDeviceChange(customMessage);
  }, []);

  return {
    snapshot,
    turnOn,
    turnOff,
    resume,
    stopRecording,
    restartForDeviceChange,
    pauseForManualMic,
    resumeAfterManualMic,
    cancelSpeakingToWaiting,
    cancelActiveTurnToWaiting,
  };
}
