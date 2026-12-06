import { BrowserCapabilities } from "./capabilities";
import { WakeWordController } from "./wake-word";

export type WakeEngineTier =
  | "porcupine-worker"
  | "porcupine-main"
  | "speech-recognition"
  | "none";

export interface SelectWakeEngineOptions {
  capabilities: BrowserCapabilities;
  picovoiceKey?: string;
  hasKeywordFile: boolean;
}

/**
 * Pure 3-tier wake engine selector:
 * - Tier 1: Porcupine Web (Worker when IndexedDB is available, else main thread)
 *           when NEXT_PUBLIC_PICOVOICE_ACCESS_KEY + /picovoice/hey-kural.ppn + WebAssembly + getUserMedia are ready.
 * - Tier 2: Browser SpeechRecognition when supported (Chrome/Edge).
 * - Tier 3: None (Hands-free unavailable; tap-to-speak remains active).
 */
export function selectWakeEngineTier({
  capabilities,
  picovoiceKey,
  hasKeywordFile,
}: SelectWakeEngineOptions): WakeEngineTier {
  const hasKey = Boolean(picovoiceKey && picovoiceKey.trim().length > 0);
  if (
    hasKey &&
    hasKeywordFile &&
    capabilities.webAssembly &&
    capabilities.getUserMedia
  ) {
    return capabilities.indexedDB ? "porcupine-worker" : "porcupine-main";
  }
  if (capabilities.speechRecognition) {
    return "speech-recognition";
  }
  return "none";
}

let cachedKeywordAvailable: boolean | null = null;

/**
 * Checks whether /picovoice/hey-kural.ppn (and porcupine_params.pv) exist in public/picovoice/.
 */
export async function checkPorcupineFilesAvailable(): Promise<boolean> {
  if (cachedKeywordAvailable !== null) {
    return cachedKeywordAvailable;
  }
  if (typeof fetch !== "function") {
    return false;
  }
  try {
    const [ppnRes, pvRes] = await Promise.all([
      fetch("/picovoice/hey-kural.ppn", { method: "HEAD" }),
      fetch("/picovoice/porcupine_params.pv", { method: "HEAD" }),
    ]);
    cachedKeywordAvailable = ppnRes.ok && pvRes.ok;
    return cachedKeywordAvailable;
  } catch {
    cachedKeywordAvailable = false;
    return false;
  }
}

export interface PorcupineWakeControllerOptions {
  accessKey: string;
  useWorker: boolean;
  getDeviceId?: () => string | null;
  onWake: (matchedLabel: string) => void;
  onError: (message: string) => void;
  onEvent?: (eventName: string) => void;
  isSpeaking?: () => boolean;
}

/**
 * Creates a WakeWordController backed by @picovoice/porcupine-web + @picovoice/web-voice-processor.
 * Runs fully on-device in the browser (Worker when IndexedDB is available, else main thread).
 */
export function createPorcupineWakeController(
  options: PorcupineWakeControllerOptions
): WakeWordController {
  let active = false;
  let engine: {
    terminate?: () => void;
    release?: () => Promise<void>;
  } | null = null;

  const stopAsync = async () => {
    active = false;
    const current = engine;
    engine = null;
    if (!current) return;
    try {
      const { WebVoiceProcessor } = await import(
        "@picovoice/web-voice-processor"
      );
      await WebVoiceProcessor.unsubscribe(
        current as Parameters<typeof WebVoiceProcessor.unsubscribe>[0]
      );
      await WebVoiceProcessor.reset();
    } catch {
      // ignore unsubscribe errors
    }
    try {
      if (typeof current.terminate === "function") {
        current.terminate();
      } else if (typeof current.release === "function") {
        await current.release();
      }
    } catch {
      // ignore release errors
    }
    options.onEvent?.("end");
  };

  const start = () => {
    if (active) return;
    active = true;
    void (async () => {
      try {
        const [{ Porcupine, PorcupineWorker }, { WebVoiceProcessor }] =
          await Promise.all([
            import("@picovoice/porcupine-web"),
            import("@picovoice/web-voice-processor"),
          ]);

        if (!active) return;

        const keyword = {
          publicPath: "/picovoice/hey-kural.ppn",
          label: "hey-kural",
          sensitivity: 0.6,
        };
        const model = {
          publicPath: "/picovoice/porcupine_params.pv",
        };

        const detectionCallback = (detection: { label?: string }) => {
          if (!active || options.isSpeaking?.()) return;
          options.onEvent?.("wake");
          options.onWake(detection?.label || "hey-kural");
        };

        const porcupineOptions = {
          processErrorCallback: (err: Error) => {
            options.onEvent?.("error:porcupine");
            options.onError(err?.message || "Wake engine error");
          },
        };

        const created = options.useWorker
          ? await PorcupineWorker.create(
              options.accessKey,
              keyword,
              detectionCallback,
              model,
              porcupineOptions
            )
          : await Porcupine.create(
              options.accessKey,
              keyword,
              detectionCallback,
              model,
              porcupineOptions
            );

        if (!active) {
          if ("terminate" in created && typeof created.terminate === "function") {
            created.terminate();
          } else if ("release" in created && typeof created.release === "function") {
            await created.release();
          }
          return;
        }

        engine = created as typeof engine;
        const chosenDeviceId = options.getDeviceId?.() ?? null;
        if (chosenDeviceId && chosenDeviceId !== "default") {
          WebVoiceProcessor.setOptions({ deviceId: chosenDeviceId }, true);
        } else {
          WebVoiceProcessor.setOptions({ deviceId: null }, true);
        }
        await WebVoiceProcessor.subscribe(
          created as Parameters<typeof WebVoiceProcessor.subscribe>[0]
        );
        options.onEvent?.("start");
      } catch (err) {
        if (!active) return;
        active = false;
        const msg =
          err instanceof Error ? err.message : "Could not start wake engine";
        options.onEvent?.("error:porcupine-init");
        options.onError(msg);
      }
    })();
  };

  return {
    start,
    stop: () => {
      void stopAsync();
    },
    abortAndWaitForEnd: async () => {
      options.onEvent?.("abort");
      await stopAsync();
    },
    isRunning: () => active,
  };
}
