"use client";

import type { VoiceGender } from "./settings";
import type { LanguageCode } from "./types";
import { createRmsVad, VAD_SAMPLE_INTERVAL_MS } from "./audio-recorder";
import { createVoiceTurn, type VoiceTurn } from "./voice-turn";
import { filterVoiceCaptureTranscript } from "./wake-word";
import {
  DEFAULT_VERTEX_LIVE_WS_PORT,
  VERTEX_LIVE_WS_PATH,
  VertexLiveServerMessage,
  downsampleFloat32,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "./vertex-live";

const TARGET_INPUT_SAMPLE_RATE = 16_000;
const OUTPUT_SAMPLE_RATE = 24_000;
const CHUNK_SAMPLES_16K = 1600; // 100 ms at 16 kHz
const WS_CONNECT_TIMEOUT_MS = 5000;
const LIVE_TURN_TIMEOUT_MS = 25_000;

const PCM_WORKLET_CODE = `
class KyrLivePcmProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch0 = input[0];
    if (!ch0 || ch0.length === 0) return true;
    const len = ch0.length;
    const mono = new Float32Array(len);
    if (input.length === 1) {
      mono.set(ch0);
    } else {
      for (let i = 0; i < len; i++) {
        let sum = 0;
        for (let c = 0; c < input.length; c++) {
          sum += input[c][i] || 0;
        }
        mono[i] = sum / input.length;
      }
    }
    this.port.postMessage(mono, [mono.buffer]);
    return true;
  }
}
registerProcessor("kyr-live-pcm-processor", KyrLivePcmProcessor);
`;

export type VertexLiveStatus =
  | "connecting"
  | "listening"
  | "waiting"
  | "speaking"
  | "muted"
  | "closed";

export interface VertexLiveSessionOptions {
  languageCode: LanguageCode;
  voiceGender: VoiceGender;
  topic?: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  deviceId?: string | null;
  wsUrl?: string | null;
  onStatusChange: (status: VertexLiveStatus) => void;
  onVolume?: (rms: number) => void;
  onSpeechActivity?: (activity: { detected: boolean; hanging: boolean }) => void;
  onRetry?: () => void;
  onTranscriptUpdate?: (turn: {
    userText: string;
    assistantText: string;
  }) => void;
  onTurnComplete?: (turn: {
    userText: string;
    assistantText: string;
  }) => void;
  onFallback: (reason: string) => void;
  onError?: (message: string) => void;
}

export interface VertexLiveSessionHandle {
  stop: () => void;
  setMuted: (muted: boolean) => void;
  sendText: (text: string) => void;
  sendAudioTurn: () => void;
}

export function resolveVertexLiveWsUrl(
  configuredUrl?: string | null,
  wsPort = DEFAULT_VERTEX_LIVE_WS_PORT
): string {
  if (configuredUrl && configuredUrl.trim()) {
    return configuredUrl.trim();
  }
  if (typeof window === "undefined") {
    return `ws://localhost:${wsPort}${VERTEX_LIVE_WS_PATH}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const hostname = window.location.hostname || "localhost";
  return `${protocol}//${hostname}:${wsPort}${VERTEX_LIVE_WS_PATH}`;
}

async function openMicStream(
  deviceId?: string | null
): Promise<MediaStream> {
  const baseAudio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };

  if (deviceId && deviceId !== "default") {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          ...baseAudio,
          deviceId: { exact: deviceId },
        },
      });
    } catch (err) {
      const name = (err as { name?: string })?.name || "";
      if (name === "OverconstrainedError" || name === "NotReadableError") {
        return await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
      }
      throw err;
    }
  }

  return await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

export function createVertexLiveSession(
  options: VertexLiveSessionOptions
): VertexLiveSessionHandle {
  let stopped = false;
  let muted = false;
  let ready = false;
  let fallbackTriggered = false;
  let followUp = false;
  let vad = createRmsVad();
  let captureStartedAt: number | null = null;
  let nextVadSampleAt = 0;
  let turn: VoiceTurn | null = null;
  let turnEnded = false;
  let lastHanging = false;
  let responseTimer: ReturnType<typeof setTimeout> | undefined;
  let replyPlaying = false;

  const listeningStatus = () => muted ? "muted" : "listening";
  const reportTurnStatus = () => {
    options.onStatusChange(replyPlaying ? "speaking" : turnEnded ? "waiting" : listeningStatus());
  };

  const markOnset = () => {
    if (turn) return;
    turn = createVoiceTurn(followUp ? "follow-up" : "manual");
    turn.log("captureStart", { provider: "vertex-live" });
    turn.log("speechOnset", { provider: "vertex-live" });
    options.onSpeechActivity?.({ detected: true, hanging: false });
  };

  const markEndpoint = (reason: "manual" | "silence") => {
    if (!turn || turnEnded) return;
    turnEnded = true;
    turn.log("endpoint", {
      reason, audioDurationMs: Math.round(performance.now() - (captureStartedAt ?? performance.now())),
    });
    options.onSpeechActivity?.({ detected: false, hanging: false });
    reportTurnStatus();
  };

  const resetActivity = () => {
    clearTimeout(responseTimer);
    responseTimer = undefined;
    vad = createRmsVad({ followUp });
    captureStartedAt = null;
    nextVadSampleAt = 0;
    turn = null;
    turnEnded = false;
    lastHanging = false;
    options.onSpeechActivity?.({ detected: false, hanging: false });
  };

  let ws: WebSocket | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  let micStream: MediaStream | null = null;
  let captureCtx: AudioContext | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let workletBlobUrl: string | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let silentGainNode: GainNode | null = null;

  const AudioCtxCtor = getAudioContextCtor();
  let playbackCtx: AudioContext | null = null;
  if (AudioCtxCtor) {
    try {
      playbackCtx = new AudioCtxCtor({ sampleRate: OUTPUT_SAMPLE_RATE });
      if (playbackCtx.state === "suspended") {
        void playbackCtx.resume().catch(() => {});
      }
    } catch {
      playbackCtx = null;
    }
  }
  let nextPlayTime = playbackCtx ? playbackCtx.currentTime : 0;
  const activePlaybackNodes = new Set<AudioBufferSourceNode>();
  let bargeInFrames = 0;

  let pending16kChunks: Float32Array[] = [];
  let pending16kLength = 0;

  let currentUserText = "";
  let currentAssistantText = "";

  const clearScheduledPlayback = () => {
    for (const node of activePlaybackNodes) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activePlaybackNodes.clear();
    if (playbackCtx) {
      nextPlayTime = playbackCtx.currentTime;
    } else {
      nextPlayTime = 0;
    }
  };

  const cleanupAudio = () => {
    clearScheduledPlayback();
    options.onVolume?.(0);

    if (workletNode) {
      try {
        workletNode.port.onmessage = null;
        workletNode.disconnect();
      } catch {
        // Ignore
      }
      workletNode = null;
    }
    if (scriptNode) {
      try {
        scriptNode.onaudioprocess = null;
        scriptNode.disconnect();
      } catch {
        // Ignore
      }
      scriptNode = null;
    }
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // Ignore
      }
      sourceNode = null;
    }
    if (silentGainNode) {
      try {
        silentGainNode.disconnect();
      } catch {
        // Ignore
      }
      silentGainNode = null;
    }
    if (workletBlobUrl) {
      URL.revokeObjectURL(workletBlobUrl);
      workletBlobUrl = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    if (captureCtx) {
      void captureCtx.close().catch(() => {});
      captureCtx = null;
    }
    if (playbackCtx) {
      void playbackCtx.close().catch(() => {});
      playbackCtx = null;
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(responseTimer);
    if (connectTimer !== null) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "stop" }));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
      ws = null;
    }
    cleanupAudio();
    options.onStatusChange("closed");
  };

  const triggerFallback = (reason: string) => {
    if (stopped || fallbackTriggered) return;
    turn?.log("drop", { reason });
    fallbackTriggered = true;
    stop();
    options.onFallback(reason);
  };

  const waitForTurn = () => {
    clearTimeout(responseTimer);
    responseTimer = setTimeout(() => {
      turn?.log("sttFailure", { provider: "vertex-live", reason: "timeout" });
      triggerFallback("turn_timeout");
    }, LIVE_TURN_TIMEOUT_MS);
  };

  const flush16kBuffer = (flushPartial = false) => {
    if (stopped || muted || !ws || ws.readyState !== WebSocket.OPEN || !ready) {
      return;
    }
    while (pending16kLength >= CHUNK_SAMPLES_16K || (flushPartial && pending16kLength > 0)) {
      const merged = new Float32Array(pending16kLength);
      let offset = 0;
      for (const piece of pending16kChunks) {
        merged.set(piece, offset);
        offset += piece.length;
      }
      const frame = merged.subarray(0, CHUNK_SAMPLES_16K);
      const rest = merged.subarray(CHUNK_SAMPLES_16K);
      pending16kChunks = rest.length > 0 ? [new Float32Array(rest)] : [];
      pending16kLength = rest.length;

      const base64 = float32ToPcm16Base64(frame);
      ws.send(
        JSON.stringify({
          type: "audio",
          data: base64,
          mimeType: "audio/pcm;rate=16000",
        })
      );
    }
  };

  const sendAudioTurn = (reason: "manual" | "silence") => {
    if (stopped || !ws || ws.readyState !== WebSocket.OPEN || !ready || !turn || turnEnded) return;
    markEndpoint(reason);
    waitForTurn();
    flush16kBuffer(true);
    ws.send(JSON.stringify({ type: "end_turn" }));
  };

  const handleCapturedFrame = (monoInput: Float32Array, inputRate: number) => {
    if (stopped) return;
    if (muted) {
      bargeInFrames = 0;
      options.onVolume?.(0);
      return;
    }
    let sumSq = 0;
    for (let i = 0; i < monoInput.length; i++) {
      sumSq += monoInput[i] * monoInput[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, monoInput.length));

    // While assistant audio is playing, gate out low-level speaker echo so
    // KYR does not interrupt itself while still allowing genuine user barge-in.
    if (activePlaybackNodes.size > 0) {
      if (rms >= 0.045) {
        bargeInFrames += 1;
      } else {
        bargeInFrames = 0;
      }
      if (bargeInFrames < 2) {
        options.onVolume?.(0);
        return;
      }
    } else {
      bargeInFrames = 0;
    }

    options.onVolume?.(rms);
    const now = performance.now();
    captureStartedAt ??= now;
    if (!turnEnded && now >= nextVadSampleAt) {
      nextVadSampleAt = now + VAD_SAMPLE_INTERVAL_MS;
      const frame = vad.sample(rms, now - captureStartedAt);
      if (frame.speechOnset) markOnset();
      if (frame.hanging !== lastHanging) {
        lastHanging = frame.hanging;
        if (!frame.hanging) {
          clearTimeout(responseTimer);
          responseTimer = undefined;
        }
        options.onSpeechActivity?.({ detected: frame.speechDetected, hanging: frame.hanging });
      }
      if (frame.reason === "silence") sendAudioTurn("silence");
    }

    const downsampled = downsampleFloat32(
      monoInput,
      inputRate,
      TARGET_INPUT_SAMPLE_RATE
    );
    pending16kChunks.push(downsampled);
    pending16kLength += downsampled.length;
    flush16kBuffer();
  };

  const enqueuePlaybackPcm = (base64Data: string) => {
    if (stopped) return;
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) return;

    if (!playbackCtx) {
      playbackCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      nextPlayTime = playbackCtx.currentTime;
    }
    if (playbackCtx.state === "suspended") {
      void playbackCtx.resume().catch(() => {});
    }

    const floatSamples = pcm16Base64ToFloat32(base64Data);
    if (floatSamples.length === 0 || !playbackCtx || stopped) return;

    const audioBuffer = playbackCtx.createBuffer(
      1,
      floatSamples.length,
      OUTPUT_SAMPLE_RATE
    );
    audioBuffer.getChannelData(0).set(floatSamples);

    const src = playbackCtx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(playbackCtx.destination);

    const now = playbackCtx.currentTime;
    const isQueueEmpty = activePlaybackNodes.size === 0;
    const startAt = isQueueEmpty
      ? Math.max(now + 0.04, nextPlayTime)
      : Math.max(now + 0.005, nextPlayTime);
    nextPlayTime = startAt + audioBuffer.duration;

    activePlaybackNodes.add(src);
    replyPlaying = true;
    reportTurnStatus();

    src.onended = () => {
      activePlaybackNodes.delete(src);
      if (!stopped && activePlaybackNodes.size === 0) {
        bargeInFrames = 0;
        // Keep the speaking state between packets until the streamed reply finishes.
        if (!turnEnded) {
          replyPlaying = false;
          reportTurnStatus();
        }
      }
    };

    src.start(startAt);
  };

  const startMicCapture = async () => {
    if (stopped) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      options.onError?.("Microphone capture is not supported in this browser.");
      triggerFallback("mic_unsupported");
      return;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      options.onError?.("AudioContext is not supported in this browser.");
      triggerFallback("audiocontext_unsupported");
      return;
    }

    try {
      micStream = await openMicStream(options.deviceId);
      if (stopped) {
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
        return;
      }

      captureCtx = new AudioCtx();
      if (captureCtx.state === "suspended") {
        await captureCtx.resume().catch(() => {});
      }

      sourceNode = captureCtx.createMediaStreamSource(micStream);
      const inputRate = captureCtx.sampleRate;
      silentGainNode = captureCtx.createGain();
      silentGainNode.gain.value = 0;
      silentGainNode.connect(captureCtx.destination);

      let usingWorklet = false;
      if (
        typeof AudioWorkletNode !== "undefined" &&
        captureCtx.audioWorklet &&
        typeof captureCtx.audioWorklet.addModule === "function"
      ) {
        try {
          const blob = new Blob([PCM_WORKLET_CODE], {
            type: "application/javascript",
          });
          workletBlobUrl = URL.createObjectURL(blob);
          await captureCtx.audioWorklet.addModule(workletBlobUrl);
          if (stopped) return;
          workletNode = new AudioWorkletNode(
            captureCtx,
            "kyr-live-pcm-processor"
          );
          workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
            if (!stopped && ev.data && ev.data.length > 0) {
              handleCapturedFrame(ev.data, inputRate);
            }
          };
          sourceNode.connect(workletNode);
          workletNode.connect(silentGainNode);
          usingWorklet = true;
        } catch {
          usingWorklet = false;
        }
      }

      if (!usingWorklet && !stopped && captureCtx && sourceNode && silentGainNode) {
        scriptNode = captureCtx.createScriptProcessor(4096, 1, 1);
        scriptNode.onaudioprocess = (ev) => {
          if (stopped) return;
          const ch0 = ev.inputBuffer.getChannelData(0);
          handleCapturedFrame(new Float32Array(ch0), inputRate);
        };
        sourceNode.connect(scriptNode);
        scriptNode.connect(silentGainNode);
      }

      if (!stopped) {
        reportTurnStatus();
      }
    } catch {
      options.onError?.("Microphone permission denied or unavailable.");
      triggerFallback("mic_unavailable");
    }
  };

  options.onStatusChange("connecting");
  const wsUrl = resolveVertexLiveWsUrl(options.wsUrl);

  try {
    ws = new WebSocket(wsUrl);
  } catch {
    triggerFallback("ws_init_failed");
    return {
      stop,
      setMuted: () => {},
      sendText: () => {},
      sendAudioTurn: () => {},
    };
  }

  connectTimer = setTimeout(() => {
    if (!ready && !stopped) {
      triggerFallback("ws_timeout");
    }
  }, WS_CONNECT_TIMEOUT_MS);

  ws.onopen = () => {
    if (stopped || !ws) return;
    ws.send(
      JSON.stringify({
        type: "start",
        languageCode: options.languageCode,
        voiceGender: options.voiceGender,
        topic: options.topic,
        history: options.history,
      })
    );
  };

  ws.onmessage = (event: MessageEvent<string>) => {
    if (stopped) return;
    let msg: VertexLiveServerMessage;
    try {
      msg = JSON.parse(event.data) as VertexLiveServerMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case "ready": {
        if (ready) return;
        ready = true;
        if (connectTimer !== null) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        void startMicCapture();
        break;
      }
      case "audio": {
        markEndpoint("silence");
        if (turn) waitForTurn();
        enqueuePlaybackPcm(msg.data);
        break;
      }
      case "input_transcript": {
        markOnset();
        currentUserText = `${currentUserText}${msg.text}`;
        options.onTranscriptUpdate?.({
          userText: currentUserText.trim(),
          assistantText: currentAssistantText.trim(),
        });
        break;
      }
      case "output_transcript": {
        markEndpoint("silence");
        if (turn) waitForTurn();
        currentAssistantText = `${currentAssistantText}${msg.text}`;
        options.onTranscriptUpdate?.({
          userText: currentUserText.trim(),
          assistantText: currentAssistantText.trim(),
        });
        break;
      }
      case "interrupted": {
        clearScheduledPlayback();
        replyPlaying = false;
        // If KYR had not produced output yet, keep accumulating into one user utterance
        if (!currentAssistantText.trim() && currentUserText.trim()) {
          currentUserText = `${currentUserText.trim()} `;
        }
        options.onStatusChange(listeningStatus());
        break;
      }
      case "turn_complete": {
        const filtered = filterVoiceCaptureTranscript(currentUserText, { allowShort: true, followUp });
        const finalizedUser = filtered.cleaned;
        const finalizedAssistant = currentAssistantText.trim();
        markEndpoint("silence");
        turn?.log("sttResult", { provider: "vertex-live", transcriptLength: currentUserText.trim().length });
        currentUserText = "";
        currentAssistantText = "";
        if (finalizedUser && finalizedAssistant) {
          followUp = true;
          options.onTurnComplete?.({
            userText: finalizedUser,
            assistantText: finalizedAssistant,
          });
        } else if (turn || finalizedUser || finalizedAssistant) {
          followUp = false;
          turn?.log("drop", { reason: finalizedUser ? "empty-reply" : filtered.reason });
          clearScheduledPlayback();
          options.onRetry?.();
        }
        resetActivity();
        replyPlaying = activePlaybackNodes.size > 0;
        reportTurnStatus();
        break;
      }
      case "fallback": {
        triggerFallback(msg.reason || "vertex_fallback");
        break;
      }
      case "error": {
        if (turn) {
          turn.log("drop", { reason: "stream-error" });
          currentUserText = "";
          currentAssistantText = "";
          resetActivity();
          clearScheduledPlayback();
          replyPlaying = false;
          options.onRetry?.();
          reportTurnStatus();
        } else {
          options.onError?.(msg.message);
        }
        break;
      }
    }
  };

  ws.onerror = () => {
    if (!ready) {
      triggerFallback("ws_error");
    }
  };

  ws.onclose = () => {
    if (!stopped && !fallbackTriggered) {
      triggerFallback(ready ? "ws_disconnected" : "ws_closed_before_ready");
    }
  };

  return {
    stop,
    sendAudioTurn: () => sendAudioTurn("manual"),
    setMuted: (nextMuted: boolean) => {
      if (nextMuted) flush16kBuffer(true);
      muted = nextMuted;
      if (!stopped && ready) reportTurnStatus();
    },
    sendText: (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || stopped || !ws || ws.readyState !== WebSocket.OPEN || !ready) {
        return;
      }
      ws.send(JSON.stringify({ type: "text", text: trimmed }));
    },
  };
}
