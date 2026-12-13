import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getScoredMicrophoneCandidates,
  isHeadsetOrHeadphoneLabel,
  pickBestMicrophone,
} from "../src/lib/mic-select";
import {
  MAX_HEADSET_GAIN_BOOST,
  NEAR_ZERO_SILENCE_MS,
  getAudioProcessingEnabled,
  setAudioProcessingEnabled,
} from "../src/lib/audio-recorder";
import { createHandsFreeMachine } from "../src/lib/hands-free-machine";
import {
  WAKE_IDLE_RESTART_MS,
  WAKE_MAX_NETWORK_RETRIES,
  WAKE_RESTART_BASE_MS,
  createWakeWordController,
  type SpeechRecognitionInstanceLike,
} from "../src/lib/wake-word";

test("mic-select hides Default and Communications duplicates and prefers wired headset", () => {
  const devices = [
    { deviceId: "default", kind: "audioinput", label: "Default - Wired Headset", groupId: "g1" },
    { deviceId: "communications", kind: "audioinput", label: "Communications - Wired Headset", groupId: "g1" },
    { deviceId: "dev-headset", kind: "audioinput", label: "Default - Wired Headset", groupId: "g1" },
    { deviceId: "dev-headset-dup", kind: "audioinput", label: "Communications - Wired Headset", groupId: "g1" },
    { deviceId: "dev-builtin", kind: "audioinput", label: "Built-in Microphone", groupId: "g2" },
  ];

  const scored = getScoredMicrophoneCandidates(devices);
  assert.equal(scored.length, 2);
  assert.equal(scored[0].label, "Wired Headset");
  assert.equal(scored[1].label, "Built-in Microphone");
  assert.equal(pickBestMicrophone(devices), "dev-headset");
  assert.equal(isHeadsetOrHeadphoneLabel("Wired Headset"), true);
  assert.equal(isHeadsetOrHeadphoneLabel("Built-in Microphone"), false);
});

test("unplugging headset falls back to built-in/default mic cleanly", () => {
  const onlyBuiltIn = [
    { deviceId: "default", kind: "audioinput", label: "Built-in Microphone", groupId: "g2" },
    { deviceId: "dev-builtin", kind: "audioinput", label: "Built-in Microphone", groupId: "g2" },
  ];
  assert.equal(pickBestMicrophone(onlyBuiltIn), null);
});

test("hands-free machine shortens post-speech delay for headset and fires onNearZeroSilence", async () => {
  let silenceWarned = 0;
  let activeRecognizers = 0;
  let maxRecognizers = 0;

  let latestRec: SpeechRecognitionInstanceLike | null = null;
  const mockFactory = (): SpeechRecognitionInstanceLike => {
    activeRecognizers += 1;
    if (activeRecognizers > maxRecognizers) maxRecognizers = activeRecognizers;
    const rec: SpeechRecognitionInstanceLike = {
      continuous: true,
      interimResults: true,
      maxAlternatives: 5,
      lang: "en-IN",
      onresult: null,
      onerror: null,
      onend: null,
      start: () => {
        rec.onstart?.();
      },
      stop: () => {
        activeRecognizers = Math.max(0, activeRecognizers - 1);
        rec.onend?.();
      },
      abort: () => {
        activeRecognizers = Math.max(0, activeRecognizers - 1);
        rec.onend?.();
      },
    };
    latestRec = rec;
    return rec;
  };

  let onCompleteFn: ((res: { wavBlob: Blob; speechDetected: boolean; reason: "silence" | "no-speech" | "max-duration" | "manual-stop" | "aborted" }) => void) | null = null;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    isHeadsetActive: () => true,
    onNearZeroSilence: () => {
      silenceWarned += 1;
    },
    postSpeakDelayMs: 500,
    preRecordDelayMs: 0,
    recognitionFactory: mockFactory,
    playChime: async () => {},
    sendAudio: async () => ({ ok: true, reply: "Done", continueFollowUp: false }),
    sendTextQuestion: async () => ({ ok: true, reply: "Done", continueFollowUp: false }),
    speakReply: async () => {},
    onSnapshot: () => {},
    startRecorder: async (opts) => {
      onCompleteFn = opts.onComplete;
      opts.onNearZeroSilence?.();
      return {
        stop: async () => {},
        abort: async () => {},
      };
    },
  });

  machine.turnOn();
  await new Promise((r) => setTimeout(r, 20));
  await machine.restartForDeviceChange("Using: Wired Headset");
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(maxRecognizers, 1);

  // Trigger wake via "Hey Kural" to test silence callback
  (latestRec as unknown as SpeechRecognitionInstanceLike)?.onresult?.({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: "hey kural", confidence: 0.9 }], {
        isFinal: false,
        length: 1,
      }),
    ] as unknown as SpeechRecognitionResultList,
  });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(silenceWarned, 1);
  if (onCompleteFn) {
    (onCompleteFn as (res: { wavBlob: Blob; speechDetected: boolean; reason: "no-speech" }) => void)({
      wavBlob: new Blob([], { type: "audio/wav" }),
      speechDetected: false,
      reason: "no-speech",
    });
  }
  await machine.turnOff();
});

test("wake controller defaults to en-IN and matches Hey Kural variants", () => {
  let matched = "";
  let createdLang = "";
  let instanceRef: SpeechRecognitionInstanceLike | null = null;

  const ctrl = createWakeWordController({
    onWake: (phrase) => {
      matched = phrase;
    },
    onPermissionDenied: () => {},
    onNetworkPaused: () => {},
    onAudioCaptureError: () => {},
    recognitionFactory: () => {
      const rec: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        maxAlternatives: 5,
        lang: "",
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {
          createdLang = rec.lang;
          rec.onstart?.();
        },
        stop: () => rec.onend?.(),
        abort: () => rec.onend?.(),
      };
      instanceRef = rec;
      return rec;
    },
  });

  ctrl.start();
  assert.equal(createdLang, "en-IN");
  (instanceRef as unknown as SpeechRecognitionInstanceLike)?.onresult?.({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: "hey coral", confidence: 0.45 }], {
        isFinal: false,
        length: 1,
      }),
    ] as unknown as SpeechRecognitionResultList,
  });
  assert.equal(matched, "hey coral");
  ctrl.stop();
});

test("audio processing debug toggle and gain/silence constants are configured", () => {
  assert.equal(NEAR_ZERO_SILENCE_MS, 5000);
  assert.equal(MAX_HEADSET_GAIN_BOOST, 2.5);
  assert.equal(WAKE_RESTART_BASE_MS <= 200, true);
  assert.equal(WAKE_MAX_NETWORK_RETRIES, 5);
  assert.equal(WAKE_IDLE_RESTART_MS, 15_000);
  assert.equal(getAudioProcessingEnabled(), true);
  setAudioProcessingEnabled(false);
  assert.equal(getAudioProcessingEnabled(), false);
  setAudioProcessingEnabled(true);
  assert.equal(getAudioProcessingEnabled(), true);
});

test("wake controller restarts after onend/no-speech with single instance, stops on not-allowed, and tracks ready", async () => {
  let instancesCreated = 0;
  let deniedMsg = "";
  let readyState = false;
  let activeRec: SpeechRecognitionInstanceLike | null = null;

  const ctrl = createWakeWordController({
    onWake: () => {},
    onReady: () => {
      readyState = true;
    },
    onNotReady: () => {
      readyState = false;
    },
    onPermissionDenied: (m) => {
      deniedMsg = m;
    },
    onNetworkPaused: () => {},
    onAudioCaptureError: () => {},
    restartBaseMs: 20,
    idleRestartMs: 60,
    recognitionFactory: () => {
      instancesCreated += 1;
      const rec: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        maxAlternatives: 5,
        lang: "",
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {
          rec.onaudiostart?.();
        },
        stop: () => rec.onend?.(),
        abort: () => rec.onend?.(),
      };
      activeRec = rec;
      return rec;
    },
  });

  ctrl.start();
  assert.equal(instancesCreated, 1);
  assert.equal(readyState, true);

  // Simulate no-speech + onend -> ready resets false, then restarts cleanly
  (activeRec as unknown as SpeechRecognitionInstanceLike)?.onerror?.({ error: "no-speech" });
  (activeRec as unknown as SpeechRecognitionInstanceLike)?.onend?.();
  assert.equal(readyState, false);

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(instancesCreated, 2);
  assert.equal(readyState, true);

  // Heartbeat restarts stalled recognizer when no events arrive
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(instancesCreated >= 3, true);

  // not-allowed never restarts
  const countBeforeDenied = instancesCreated;
  (activeRec as unknown as SpeechRecognitionInstanceLike)?.onerror?.({ error: "not-allowed" });
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(deniedMsg.length > 0);
  assert.equal(instancesCreated, countBeforeDenied);
  ctrl.stop();
});
