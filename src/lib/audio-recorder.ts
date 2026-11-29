/**
 * Client-side 16 kHz mono WAV audio recorder with 29-second auto-stop.
 * Uses AudioContext + linear resampling + 16-bit PCM WAV encoding.
 */

const TARGET_SAMPLE_RATE = 16000;
export const MAX_RECORDING_SECONDS = 29;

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

export async function startWavRecording(
  onAutoStop: (wavBlob: Blob) => void,
  onTick?: (secondsElapsed: number) => void
): Promise<RecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;

  const audioCtx = new AudioCtx();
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
    clearTimeout(autoStopTimer);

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

  const autoStopTimer = setTimeout(async () => {
    if (!stopped) {
      const blob = await finalize();
      onAutoStop(blob);
    }
  }, MAX_RECORDING_SECONDS * 1000);

  return {
    stop: finalize,
  };
}
