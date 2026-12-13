/**
 * Client-side 16 kHz mono WAV audio recorder with 29-second auto-stop.
 * Uses AudioContext + linear resampling + 16-bit PCM WAV encoding.
 */

const TARGET_SAMPLE_RATE = 16000;
export const MAX_RECORDING_SECONDS = 0; // 0 = no time limit
export const VAD_VOLUME_THRESHOLD = 0.02;
export const VAD_SILENCE_STOP_MS = 1500;
export const VAD_NO_SPEECH_TIMEOUT_MS = 6000;
export const VAD_NOISE_CALIBRATION_MS = 350;
export const VAD_IGNORE_INITIAL_MS = 250;
export const VAD_MIN_SPEECH_MS = 300;
export const MEDIARECORDER_TIMESLICE_MS = 250;
export const MIN_WAV_BYTES = 2000;

export type VadStopReason = "silence" | "no-speech";

export interface VadOptions {
  /** RMS threshold (0..1) to detect speech onset. Defaults to VAD_VOLUME_THRESHOLD. */
  volumeThreshold?: number;
  /** Milliseconds of silence after speech starts before stopping. Defaults to VAD_SILENCE_STOP_MS. */
  silenceStopMs?: number;
  /** Milliseconds to wait for speech to begin before timing out. Defaults to VAD_NO_SPEECH_TIMEOUT_MS. */
  noSpeechTimeoutMs?: number;
  /** Called when VAD stops recording due to silence or no-speech timeout. */
  onVadStop: (wavBlob: Blob, reason: VadStopReason) => void;
}

/**
 * Plays a short soft two-tone chime via the Web Audio API (no external audio files).
 */
export async function playWakeChime(): Promise<void> {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playTone(523.25, 0, 0.11); // C5
    playTone(659.25, 0.09, 0.14); // E5

    await new Promise((resolve) => setTimeout(resolve, 250));
    await ctx.close();
  } catch {
    // Ignore audio context errors if blocked or unsupported
  }
}

function downsampleBuffer(
  buffer: Float32Array,
  inputSampleRate: number,
  outputSampleRate: number
): Float32Array {
  if (inputSampleRate === outputSampleRate) {
    return buffer;
  }
  const ratio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const index0 = Math.floor(srcIndex);
    const index1 = Math.min(index0 + 1, buffer.length - 1);
    const frac = srcIndex - index0;
    result[i] = buffer[index0] * (1 - frac) + buffer[index1] * frac;
  }

  return result;
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate (16-bit mono)
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export interface RecorderHandle {
  stop: () => Promise<Blob>;
}

let audioProcessingEnabled = true;

export function getAudioProcessingEnabled(): boolean {
  return audioProcessingEnabled;
}

export function setAudioProcessingEnabled(enabled: boolean): void {
  audioProcessingEnabled = enabled;
}

export const NEAR_ZERO_SILENCE_RMS = 0.0015;
export const NEAR_ZERO_SILENCE_MS = 5000;
export const MAX_HEADSET_GAIN_BOOST = 2.5;

async function openMicStreamWithFallback(
  deviceId: string | null | undefined,
  onFallback?: (message: string) => void,
  extraConstraints: MediaTrackConstraints = {}
): Promise<MediaStream> {
  const proc = audioProcessingEnabled;
  const baseAudio: MediaTrackConstraints = {
    echoCancellation: proc,
    noiseSuppression: proc,
    autoGainControl: proc,
    channelCount: 1,
    ...extraConstraints,
  };

  const with16k: MediaTrackConstraints = {
    ...baseAudio,
    sampleRate: { ideal: TARGET_SAMPLE_RATE },
  };

  if (deviceId && deviceId !== "default") {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          ...with16k,
          deviceId: { exact: deviceId },
        },
      });
    } catch (err) {
      const name = (err as { name?: string })?.name || "";
      if (name === "OverconstrainedError" || name === "NotReadableError") {
        onFallback?.("Headset microphone unavailable; using system default.");
        return await navigator.mediaDevices.getUserMedia({
          audio: with16k,
        });
      }
      throw err;
    }
  }

  return await navigator.mediaDevices.getUserMedia({
    audio: with16k,
  });
}

export async function startWavRecording(
  onAutoStop: (wavBlob: Blob) => void,
  onTick?: (secondsElapsed: number) => void,
  vadOptions?: VadOptions,
  deviceId?: string | null,
  onDeviceFallback?: (message: string) => void
): Promise<RecorderHandle> {
  const stream = await openMicStreamWithFallback(deviceId, onDeviceFallback, {
    channelCount: 1,
  });

  const audioCtx = await createResumedAudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let stopped = false;

  processor.onaudioprocess = (event) => {
    if (stopped) return;
    const channelData = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channelData));
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  let analyser: AnalyserNode | null = null;
  let vadInterval: ReturnType<typeof setInterval> | null = null;
  if (vadOptions) {
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
  }

  let elapsed = 0;
  const tickInterval = setInterval(() => {
    elapsed += 1;
    onTick?.(elapsed);
  }, 1000);

  const finalize = async (): Promise<Blob> => {
    if (stopped) {
      return new Blob([], { type: "audio/wav" });
    }
    stopped = true;
    clearInterval(tickInterval);
    if (autoStopTimer !== null) {
      clearTimeout(autoStopTimer);
    }
    if (vadInterval) {
      clearInterval(vadInterval);
      vadInterval = null;
    }

    if (analyser) {
      analyser.disconnect();
    }
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());

    const inputRate = audioCtx.sampleRate;
    await audioCtx.close();

    const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const downsampled = downsampleBuffer(merged, inputRate, TARGET_SAMPLE_RATE);
    return encodeWav(downsampled, TARGET_SAMPLE_RATE);
  };

  if (vadOptions && analyser) {
    const threshold = vadOptions.volumeThreshold ?? VAD_VOLUME_THRESHOLD;
    const silenceStopMs = vadOptions.silenceStopMs ?? VAD_SILENCE_STOP_MS;
    const noSpeechTimeoutMs =
      vadOptions.noSpeechTimeoutMs ?? VAD_NO_SPEECH_TIMEOUT_MS;
    const sampleBuf = new Float32Array(analyser.fftSize);
    const startedAt = Date.now();
    let speechStarted = false;
    let lastSpeechAt = startedAt;

    vadInterval = setInterval(() => {
      if (stopped || !analyser) return;
      analyser.getFloatTimeDomainData(sampleBuf);
      let sumSq = 0;
      for (let i = 0; i < sampleBuf.length; i++) {
        sumSq += sampleBuf[i] * sampleBuf[i];
      }
      const rms = Math.sqrt(sumSq / sampleBuf.length);
      const now = Date.now();

      if (rms >= threshold) {
        speechStarted = true;
        lastSpeechAt = now;
      } else if (speechStarted && now - lastSpeechAt >= silenceStopMs) {
        void finalize().then((blob) => vadOptions.onVadStop(blob, "silence"));
      } else if (!speechStarted && now - startedAt >= noSpeechTimeoutMs) {
        void finalize().then(() =>
          vadOptions.onVadStop(
            new Blob([], { type: "audio/wav" }),
            "no-speech"
          )
        );
      }
    }, 80);
  }

  const autoStopTimer =
    MAX_RECORDING_SECONDS > 0
      ? setTimeout(async () => {
          if (!stopped) {
            const blob = await finalize();
            onAutoStop(blob);
          }
        }, MAX_RECORDING_SECONDS * 1000)
      : null;

  return {
    stop: finalize,
  };
}

export interface MediaRecorderVadResult {
  wavBlob: Blob;
  speechDetected: boolean;
  reason: "silence" | "no-speech" | "max-duration" | "manual-stop" | "aborted";
}

export interface VadCalibrationInfo {
  sampleRate: number;
  noiseFloor: number;
  threshold: number;
}

export interface MediaRecorderVadOptions {
  deviceId?: string | null;
  volumeThreshold?: number;
  silenceStopMs?: number;
  noSpeechTimeoutMs?: number;
  ignoreInitialMs?: number;
  minSpeechMs?: number;
  maxDurationSeconds?: number;
  onVolume?: (rms: number) => void;
  onCalibration?: (info: VadCalibrationInfo) => void;
  onDeviceFallback?: (message: string) => void;
  onNearZeroSilence?: () => void;
  gainBoost?: number;
  onTick?: (secondsElapsed: number) => void;
  onComplete: (result: MediaRecorderVadResult) => void;
}

export interface MediaRecorderVadHandle {
  stop: () => Promise<void>;
  abort: () => Promise<void>;
}

/**
 * Converts a browser-recorded MediaRecorder Blob (webm/ogg/mp4) to 16 kHz mono PCM WAV.
 */
async function convertBlobTo16kWav(rawBlob: Blob): Promise<Blob> {
  if (rawBlob.size === 0) {
    return new Blob([], { type: "audio/wav" });
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  try {
    const arrayBuf = await rawBlob.arrayBuffer();
    const audioBuf = await decodeCtx.decodeAudioData(arrayBuf);
    const channel0 = audioBuf.getChannelData(0);
    const downsampled = downsampleBuffer(
      channel0,
      audioBuf.sampleRate,
      TARGET_SAMPLE_RATE
    );
    if (downsampled.length === 0) {
      return new Blob([], { type: "audio/wav" });
    }
    return encodeWav(downsampled, TARGET_SAMPLE_RATE);
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

const PCM_WORKLET_CODE = `
class KyrPcmProcessor extends AudioWorkletProcessor {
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
registerProcessor("kyr-pcm-processor", KyrPcmProcessor);
`;

async function createResumedAudioContext(): Promise<AudioContext> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === "suspended") {
    await ctx.resume().catch(() => {});
  }
  return ctx;
}

/**
 * Captures raw PCM audio using AudioWorklet (with ScriptProcessorNode fallback) + AnalyserNode VAD,
 * downmixes to mono, resamples to 16 kHz, releases all mic tracks, and encodes WAV in the browser.
 * Does not depend on MediaRecorder or browser-specific audio codecs.
 */
export async function startMediaRecorderVadCapture(
  options: MediaRecorderVadOptions
): Promise<MediaRecorderVadHandle> {
  const stream = await openMicStreamWithFallback(
    options.deviceId,
    options.onDeviceFallback
  );

  const audioCtx = await createResumedAudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const gainNode = audioCtx.createGain();
  gainNode.gain.value = Math.min(
    MAX_HEADSET_GAIN_BOOST,
    Math.max(1.0, options.gainBoost ?? 1.6)
  );

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(gainNode);
  gainNode.connect(analyser);

  const pcmChunks: Float32Array[] = [];
  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let workletBlobUrl: string | null = null;

  let usingWorklet = false;
  if (
    typeof AudioWorkletNode !== "undefined" &&
    audioCtx.audioWorklet &&
    typeof audioCtx.audioWorklet.addModule === "function"
  ) {
    try {
      const blob = new Blob([PCM_WORKLET_CODE], {
        type: "application/javascript",
      });
      workletBlobUrl = URL.createObjectURL(blob);
      await audioCtx.audioWorklet.addModule(workletBlobUrl);
      workletNode = new AudioWorkletNode(audioCtx, "kyr-pcm-processor");
      workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
        if (!finalized && ev.data && ev.data.length > 0) {
          pcmChunks.push(ev.data);
        }
      };
      gainNode.connect(workletNode);
      workletNode.connect(audioCtx.destination);
      usingWorklet = true;
    } catch {
      usingWorklet = false;
    }
  }

  if (!usingWorklet) {
    scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
    scriptNode.onaudioprocess = (ev) => {
      if (finalized) return;
      const channelData = ev.inputBuffer.getChannelData(0);
      pcmChunks.push(new Float32Array(channelData));
    };
    gainNode.connect(scriptNode);
    scriptNode.connect(audioCtx.destination);
  }

  const maxThreshold = options.volumeThreshold ?? VAD_VOLUME_THRESHOLD;
  const silenceStopMs = options.silenceStopMs ?? VAD_SILENCE_STOP_MS;
  const noSpeechTimeoutMs =
    options.noSpeechTimeoutMs ?? VAD_NO_SPEECH_TIMEOUT_MS;
  const ignoreInitialMs = options.ignoreInitialMs ?? VAD_IGNORE_INITIAL_MS;
  const minSpeechMs = options.minSpeechMs ?? VAD_MIN_SPEECH_MS;
  const maxSeconds = options.maxDurationSeconds ?? MAX_RECORDING_SECONDS;

  let finalized = false;
  let speechDetected = false;
  let calibrated = false;
  let noiseSum = 0;
  let noiseCount = 0;
  let activeThreshold = maxThreshold;
  const startedAt = Date.now();
  let lastSpeechAt = startedAt;
  let aboveThresholdSince: number | null = null;
  let nearZeroSince: number | null = null;
  let nearZeroNotified = false;
  let elapsed = 0;

  const tickInterval = setInterval(() => {
    elapsed += 1;
    options.onTick?.(elapsed);
  }, 1000);

  const sampleBuf = new Float32Array(analyser.fftSize);
  const vadInterval = setInterval(() => {
    if (finalized) return;
    const now = Date.now();

    analyser.getFloatTimeDomainData(sampleBuf);
    let sumSq = 0;
    for (let i = 0; i < sampleBuf.length; i++) {
      sumSq += sampleBuf[i] * sampleBuf[i];
    }
    const rms = Math.sqrt(sumSq / sampleBuf.length);

    if (now - startedAt < VAD_NOISE_CALIBRATION_MS) {
      noiseSum += rms;
      noiseCount += 1;
    } else if (!calibrated) {
      calibrated = true;
      const noiseFloor = noiseCount > 0 ? noiseSum / noiseCount : 0;
      activeThreshold = Math.min(maxThreshold, Math.max(noiseFloor * 3, 0.004));
      options.onCalibration?.({
        sampleRate: audioCtx.sampleRate,
        noiseFloor,
        threshold: activeThreshold,
      });
    }

    if (now - startedAt < ignoreInitialMs) {
      options.onVolume?.(0);
      return;
    }

    options.onVolume?.(rms);

    if (!speechDetected && !nearZeroNotified) {
      if (rms < NEAR_ZERO_SILENCE_RMS) {
        if (nearZeroSince === null) {
          nearZeroSince = now;
        } else if (now - nearZeroSince >= NEAR_ZERO_SILENCE_MS) {
          nearZeroNotified = true;
          options.onNearZeroSilence?.();
        }
      } else {
        nearZeroSince = null;
      }
    }

    if (rms >= activeThreshold) {
      if (aboveThresholdSince === null) {
        aboveThresholdSince = now;
      }
      if (!speechDetected && now - aboveThresholdSince >= minSpeechMs) {
        speechDetected = true;
      }
      if (speechDetected) {
        lastSpeechAt = now;
      }
    } else {
      aboveThresholdSince = null;
      if (speechDetected && now - lastSpeechAt >= silenceStopMs) {
        void finish("silence");
      } else if (!speechDetected && now - startedAt >= noSpeechTimeoutMs) {
        void finish("no-speech");
      }
    }
  }, 80);

  const maxTimer =
    maxSeconds > 0
      ? setTimeout(() => {
          if (!finalized) {
            void finish("max-duration");
          }
        }, maxSeconds * 1000)
      : null;

  const finish = async (
    reason: MediaRecorderVadResult["reason"]
  ): Promise<void> => {
    if (finalized) return;
    finalized = true;
    clearInterval(tickInterval);
    clearInterval(vadInterval);
    if (maxTimer !== null) {
      clearTimeout(maxTimer);
    }
    options.onVolume?.(0);

    const inputRate = audioCtx.sampleRate;
    try {
      if (workletNode) {
        workletNode.port.onmessage = null;
        workletNode.disconnect();
      }
      if (scriptNode) {
        scriptNode.onaudioprocess = null;
        scriptNode.disconnect();
      }
      analyser.disconnect();
      source.disconnect();
    } catch {
      // ignore disconnect errors
    } finally {
      if (workletBlobUrl) {
        URL.revokeObjectURL(workletBlobUrl);
      }
      stream.getTracks().forEach((t) => t.stop());
      await audioCtx.close().catch(() => {});
    }

    if (reason === "aborted" || reason === "no-speech" || !speechDetected) {
      options.onComplete({
        wavBlob: new Blob([], { type: "audio/wav" }),
        speechDetected,
        reason,
      });
      return;
    }

    const totalLength = pcmChunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLength === 0) {
      options.onComplete({
        wavBlob: new Blob([], { type: "audio/wav" }),
        speechDetected,
        reason,
      });
      return;
    }

    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of pcmChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    const downsampled = downsampleBuffer(merged, inputRate, TARGET_SAMPLE_RATE);
    const wavBlob = encodeWav(downsampled, TARGET_SAMPLE_RATE);

    options.onComplete({
      wavBlob,
      speechDetected,
      reason,
    });
  };

  return {
    stop: () => finish("manual-stop"),
    abort: () => finish("aborted"),
  };
}

export interface MicTestResult {
  status: "ok" | "quiet" | "none";
  message: string;
  peakRms: number;
  sampleRate: number;
}

/**
 * Runs a 5-second live microphone volume test on the selected deviceId,
 * releasing all tracks and closing AudioContext when finished.
 */
export async function runMicrophoneTest(
  deviceId: string | null,
  onVolume: (rms: number) => void,
  durationMs = 5000
): Promise<MicTestResult> {
  const stream = await openMicStreamWithFallback(deviceId);

  const audioCtx = await createResumedAudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const gainNode = audioCtx.createGain();
  gainNode.gain.value = 1.6;

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(gainNode);
  gainNode.connect(analyser);

  const sampleRate = audioCtx.sampleRate;
  const sampleBuf = new Float32Array(analyser.fftSize);
  let peakRms = 0;

  return new Promise<MicTestResult>((resolve) => {
    const interval = setInterval(() => {
      analyser.getFloatTimeDomainData(sampleBuf);
      let sumSq = 0;
      for (let i = 0; i < sampleBuf.length; i++) {
        sumSq += sampleBuf[i] * sampleBuf[i];
      }
      const rms = Math.sqrt(sumSq / sampleBuf.length);
      if (rms > peakRms) peakRms = rms;
      onVolume(rms);
    }, 80);

    setTimeout(() => {
      clearInterval(interval);
      onVolume(0);
      try {
        analyser.disconnect();
        source.disconnect();
      } catch {
        // ignore
      }
      stream.getTracks().forEach((t) => t.stop());
      void audioCtx.close().catch(() => {});

      if (peakRms >= 0.015) {
        resolve({
          status: "ok",
          message: "I can hear you",
          peakRms,
          sampleRate,
        });
      } else if (peakRms >= 0.003) {
        resolve({
          status: "quiet",
          message: "Very quiet, move closer or raise the input volume",
          peakRms,
          sampleRate,
        });
      } else {
        resolve({
          status: "none",
          message:
            "I can't hear anything. Check that your headset is plugged in all the way and selected as the input.",
          peakRms,
          sampleRate,
        });
      }
    }, durationMs);
  });
}
