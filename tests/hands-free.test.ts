import test from "node:test";
import assert from "node:assert/strict";
import {
  SpeechRecognitionInstanceLike,
  WAKE_PHRASES,
  createWakeWordController,
  filterHandsFreeTranscript,
  filterVoiceCaptureTranscript,
  matchesWakePhrase,
  normalizeTranscript,
} from "../src/lib/wake-word";
import { startWavRecording } from "../src/lib/audio-recorder";
import { transcribeVoiceTurn } from "../src/lib/voice-turn";
import {
  HandsFreeSnapshot,
  HandsFreeState,
  VoiceUiState,
  createHandsFreeMachine,
  deriveVoiceUiState,
} from "../src/lib/hands-free-machine";
import {
  computeAdaptiveThreshold,
  isBluetoothDeviceLabel,
  listAudioInputDevices,
  resolveSelectedDevice,
} from "../src/lib/mic-devices";
import {
  getScoredMicrophoneCandidates,
  pickBestMicrophone,
} from "../src/lib/mic-select";
import {
  DEFAULT_SETTINGS,
  loadSettingsFromStorage,
  resolveHandsFreeStartupAction,
  saveSettingsToStorage,
  validateSettings,
} from "../src/lib/settings";
import {
  CONFIRMED_BULBUL_V3_SPEAKER_SET,
  getSarvamSpeakerForGender,
  pickBrowserVoice,
} from "../src/lib/voices";
import { detectCapabilities } from "../src/lib/capabilities";
import { selectWakeEngineTier } from "../src/lib/wake-engine";

interface MockRec extends SpeechRecognitionInstanceLike {
  started?: boolean;
  stopped?: boolean;
}

function makeMockRec(instances: MockRec[]): MockRec {
  const inst: MockRec = {
    continuous: false,
    interimResults: false,
    lang: "",
    maxAlternatives: 1,
    onresult: null,
    onerror: null,
    onend: null,
    started: false,
    stopped: false,
    start() {
      this.started = true;
    },
    stop() {
      this.stopped = true;
    },
    abort() {
      this.stopped = true;
      this.onend?.();
    },
  };
  instances.push(inst);
  return inst;
}

test("settings: defaults, persistence, corrupted fallback, private-mode safety, and startup cases", () => {
  // 1. Defaults on first visit
  assert.equal(DEFAULT_SETTINGS.handsFreeDefault, true);
  assert.equal(DEFAULT_SETTINGS.voiceReplies, true);
  assert.equal(DEFAULT_SETTINGS.voiceGender, "female");
  assert.equal(DEFAULT_SETTINGS.handsFreeConsentGiven, false);

  // 2. Persistence across reload
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  saveSettingsToStorage(
    {
      handsFreeDefault: false,
      voiceReplies: false,
      voiceGender: "male",
      speechRate: 1.0,
      handsFreeConsentGiven: true,
      uiLanguage: "ta-IN",
    },
    mockStorage
  );
  const reloaded = loadSettingsFromStorage(mockStorage);
  assert.equal(reloaded.handsFreeDefault, false);
  assert.equal(reloaded.voiceReplies, false);
  assert.equal(reloaded.voiceGender, "male");
  assert.equal(reloaded.handsFreeConsentGiven, true);
  assert.equal(reloaded.uiLanguage, "ta-IN");

  // 3. Corrupted or unknown stored values fall back to defaults
  mockStorage.setItem("kyr.settings.v1", "{bad-json");
  assert.deepEqual(loadSettingsFromStorage(mockStorage), DEFAULT_SETTINGS);

  const partial = validateSettings({
    handsFreeDefault: "yes",
    voiceGender: "robot",
    uiLanguage: "fr-FR",
    voiceReplies: false,
  });
  assert.equal(partial.handsFreeDefault, true);
  assert.equal(partial.voiceGender, "female");
  assert.equal(partial.uiLanguage, "hi-IN");
  assert.equal(partial.voiceReplies, false);

  // 4. localStorage unavailable (private mode throws) -> no error, falls back to defaults
  const throwingStorage = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {
      throw new Error("SecurityError");
    },
  };
  assert.doesNotThrow(() => saveSettingsToStorage(DEFAULT_SETTINGS, throwingStorage));
  assert.deepEqual(loadSettingsFromStorage(throwingStorage), DEFAULT_SETTINGS);

  // 5. Startup logic for all 4 cases
  assert.equal(
    resolveHandsFreeStartupAction({
      supported: true,
      handsFreeDefault: true,
      handsFreeConsentGiven: true,
      micPermission: "granted",
    }),
    "auto-arm"
  );
  assert.equal(
    resolveHandsFreeStartupAction({
      supported: true,
      handsFreeDefault: true,
      handsFreeConsentGiven: true,
      micPermission: "prompt",
    }),
    "wait-for-gesture"
  );
  assert.equal(
    resolveHandsFreeStartupAction({
      supported: true,
      handsFreeDefault: true,
      handsFreeConsentGiven: false,
      micPermission: "granted",
    }),
    "wait-for-gesture-with-consent"
  );
  assert.equal(
    resolveHandsFreeStartupAction({
      supported: true,
      handsFreeDefault: false,
      handsFreeConsentGiven: false,
      micPermission: "prompt",
    }),
    "off"
  );
});

test("voices: Sarvam Bulbul v3 gender mapping and browser voice selection", () => {
  const femaleSpeaker = getSarvamSpeakerForGender("female");
  const maleSpeaker = getSarvamSpeakerForGender("male");
  assert.equal(femaleSpeaker, "priya");
  assert.equal(maleSpeaker, "shubh");
  assert.equal(CONFIRMED_BULBUL_V3_SPEAKER_SET.has(femaleSpeaker), true);
  assert.equal(CONFIRMED_BULBUL_V3_SPEAKER_SET.has(maleSpeaker), true);

  const mockVoices = [
    { name: "Microsoft Neerja Online", lang: "en-IN" },
    { name: "Microsoft Prabhat Online", lang: "en-IN" },
    { name: "Google हिन्दी", lang: "hi-IN" },
  ] as unknown as SpeechSynthesisVoice[];

  const pickF = pickBrowserVoice(mockVoices, "en-IN", "female");
  assert.equal(pickF.genderMatched, true);
  assert.equal(pickF.voice?.name, "Microsoft Neerja Online");

  const pickM = pickBrowserVoice(mockVoices, "en-IN", "male");
  assert.equal(pickM.genderMatched, true);
  assert.equal(pickM.voice?.name, "Microsoft Prabhat Online");

  const pickHiM = pickBrowserVoice(mockVoices, "hi-IN", "male");
  assert.equal(pickHiM.hasLanguageVoice, true);
  assert.equal(pickHiM.genderMatched, false);
});

test("pickBestMicrophone: selects USB/Bluetooth headsets, excludes virtual, handles ties and fallback", () => {
  // 1. Laptop array mic + USB headset -> USB headset wins
  assert.equal(
    pickBestMicrophone([
      { deviceId: "default", kind: "audioinput", label: "Default", groupId: "g-int" },
      { deviceId: "communications", kind: "audioinput", label: "Comm", groupId: "g-int" },
      { deviceId: "int-1", kind: "audioinput", label: "Microphone Array (Realtek)", groupId: "g-int" },
      { deviceId: "usb-1", kind: "audioinput", label: "Logitech USB Headset", groupId: "g-usb" },
    ]),
    "usb-1"
  );

  // 2. Bluetooth headset connected -> Bluetooth headset wins
  assert.equal(
    pickBestMicrophone([
      { deviceId: "default", kind: "audioinput", label: "Default", groupId: "g-int" },
      { deviceId: "int-1", kind: "audioinput", label: "Built-in Microphone", groupId: "g-int" },
      { deviceId: "bt-1", kind: "audioinput", label: "Sony WH-1000XM5 Hands-Free", groupId: "g-bt" },
    ]),
    "bt-1"
  );

  // 3. Only built-in mic -> returns null (use system default)
  assert.equal(
    pickBestMicrophone([
      { deviceId: "default", kind: "audioinput", label: "Default", groupId: "g-int" },
      { deviceId: "int-1", kind: "audioinput", label: "Microphone Array (Realtek)", groupId: "g-int" },
    ]),
    null
  );

  // 4. Virtual "Stereo Mix" device -> excluded even if it had preferred keywords
  const scored = getScoredMicrophoneCandidates([
    { deviceId: "virt-1", kind: "audioinput", label: "Stereo Mix (Realtek)", groupId: "g-v" },
    { deviceId: "virt-2", kind: "audioinput", label: "Virtual USB Headset Loopback", groupId: "g-v2" },
  ]);
  assert.equal(scored[0].excluded, true);
  assert.equal(scored[1].excluded, true);
  assert.equal(pickBestMicrophone(scored), null);

  // 5. Tie between two +10 headsets -> system default wins
  assert.equal(
    pickBestMicrophone([
      { deviceId: "default", kind: "audioinput", label: "Default", groupId: "g-usb" },
      { deviceId: "usb-1", kind: "audioinput", label: "Logitech USB Headset", groupId: "g-usb" },
      { deviceId: "bt-1", kind: "audioinput", label: "Bluetooth Earbuds", groupId: "g-bt" },
    ]),
    "usb-1"
  );

  // 6. Headset disappears -> falls back to null (system default)
  assert.equal(
    pickBestMicrophone([
      { deviceId: "default", kind: "audioinput", label: "Default", groupId: "g-int" },
      { deviceId: "int-1", kind: "audioinput", label: "Internal Microphone", groupId: "g-int" },
    ]),
    null
  );
});

test("capabilities & wake engine tiers: Chrome, Firefox, and Safari detection", () => {
  // Chrome-like
  const chromeCaps = detectCapabilities({
    isSecureContext: true,
    navigator: {
      mediaDevices: { getUserMedia: async () => ({}) },
      wakeLock: { request: async () => ({}) },
    },
    AudioContext: { prototype: { audioWorklet: {} } },
    AudioWorkletNode: function () {},
    webkitSpeechRecognition: function () {},
    speechSynthesis: {},
    indexedDB: {},
  });
  assert.equal(chromeCaps.isSecureContext, true);
  assert.equal(chromeCaps.speechRecognition, true);
  assert.equal(chromeCaps.wakeLock, true);
  assert.equal(chromeCaps.audioWorklet, true);
  assert.equal(
    selectWakeEngineTier({
      capabilities: chromeCaps,
      picovoiceKey: "",
      hasKeywordFile: false,
    }),
    "speech-recognition"
  );

  // Firefox-like (no SpeechRecognition, no WakeLock, has WebAssembly + IndexedDB)
  const firefoxCaps = detectCapabilities({
    isSecureContext: true,
    navigator: {
      mediaDevices: { getUserMedia: async () => ({}) },
    },
    AudioContext: { prototype: { audioWorklet: {} } },
    AudioWorkletNode: function () {},
    speechSynthesis: {},
    indexedDB: {},
  });
  assert.equal(firefoxCaps.speechRecognition, false);
  assert.equal(firefoxCaps.wakeLock, false);
  assert.equal(
    selectWakeEngineTier({
      capabilities: firefoxCaps,
      picovoiceKey: "pk_test",
      hasKeywordFile: true,
    }),
    "porcupine-worker"
  );
  assert.equal(
    selectWakeEngineTier({
      capabilities: firefoxCaps,
      picovoiceKey: "",
      hasKeywordFile: false,
    }),
    "none"
  );

  // Safari-like without IndexedDB (private browsing) -> porcupine-main when key+ppn present
  const safariNoIdbCaps = detectCapabilities({
    location: { protocol: "https:", hostname: "example.com" },
    navigator: {
      mediaDevices: { getUserMedia: async () => ({}) },
    },
    webkitAudioContext: { prototype: {} },
    speechSynthesis: {},
  });
  assert.equal(safariNoIdbCaps.isSecureContext, true);
  assert.equal(safariNoIdbCaps.audioContext, true);
  assert.equal(safariNoIdbCaps.indexedDB, false);
  assert.equal(
    selectWakeEngineTier({
      capabilities: safariNoIdbCaps,
      picovoiceKey: "pk_test",
      hasKeywordFile: true,
    }),
    "porcupine-main"
  );
});

test("mic devices: enumerateDevices, selection, fallback on disconnect, Bluetooth tip, and adaptive threshold", async () => {
  const origNav = globalThis.navigator;
  let mockDevices = [
    { deviceId: "default", kind: "audioinput", label: "Built-in Mic" },
    { deviceId: "usb-1", kind: "audioinput", label: "Logitech USB Headset" },
    { deviceId: "bt-1", kind: "audioinput", label: "AirPods Hands-Free AG Audio" },
    { deviceId: "spk-1", kind: "audiooutput", label: "Speakers" },
  ];

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => mockDevices,
      },
    },
  });

  try {
    const listed = await listAudioInputDevices();
    assert.equal(listed.length, 3);
    assert.equal(listed[0].isDefault, true);

    const pickedBt = resolveSelectedDevice(listed, "bt-1");
    assert.equal(pickedBt.selectedId, "bt-1");
    assert.equal(pickedBt.fellBack, false);

    // Bluetooth tip detection
    assert.equal(isBluetoothDeviceLabel("AirPods Hands-Free AG Audio"), true);
    assert.equal(isBluetoothDeviceLabel("Galaxy Buds2 Pro"), true);
    assert.equal(isBluetoothDeviceLabel("Bluetooth Headset"), true);
    assert.equal(isBluetoothDeviceLabel("Logitech USB Headset"), false);

    // Selected device disappears -> falls back to default
    mockDevices = mockDevices.filter((d) => d.deviceId !== "bt-1");
    const updated = await listAudioInputDevices();
    const afterDisconnect = resolveSelectedDevice(updated, "bt-1");
    assert.equal(afterDisconnect.fellBack, true);
    assert.equal(afterDisconnect.selectedId, "default");
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: origNav,
    });
  }

  // Adaptive threshold: max(noiseFloor * 3, 0.008) capped at 0.02
  assert.equal(computeAdaptiveThreshold(0.001), 0.008);
  assert.equal(computeAdaptiveThreshold(0.005), 0.015);
  assert.equal(computeAdaptiveThreshold(0.015), 0.02);
});

test("devicechange: restartForDeviceChange restarts wake recognizer cleanly", async () => {
  const instances: MockRec[] = [];
  let lastSnap: HandsFreeSnapshot | null = null;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    recognitionFactory: () => makeMockRec(instances),
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async () => {},
    onSnapshot: (snap) => {
      lastSnap = snap;
    },
  });

  machine.turnOn();
  assert.equal(instances.length, 1);

  await machine.restartForDeviceChange("Microphone changed: Logitech USB Headset");
  assert.equal(instances.length, 2);
  assert.ok(lastSnap);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "WAITING_FOR_WAKE");
  assert.equal(
    (lastSnap as HandsFreeSnapshot).statusMessage,
    "Microphone changed: Logitech USB Headset"
  );
  await machine.turnOff();
});

test("transcript filter: rejects filler/wake-only and accepts real questions", () => {
  const rejected = [
    "Okay",
    "ok.",
    "hmm",
    "Hey Kural",
    "Hey, Kural.",
    "thank you",
    "hello",
    "yes",
  ];
  for (const input of rejected) {
    const res = filterHandsFreeTranscript(input);
    assert.equal(res.accepted, false, `Expected reject for "${input}"`);
  }

  const real1 = filterHandsFreeTranscript("I have not been paid for 3 months");
  assert.equal(real1.accepted, true);
  assert.equal(real1.cleaned, "I have not been paid for 3 months");

  const real2 = filterHandsFreeTranscript("Hey Kural how do I file an FIR");
  assert.equal(real2.accepted, true);
  assert.equal(real2.cleaned, "how do I file an FIR");

  assert.equal(filterVoiceCaptureTranscript("Yes", { followUp: true }).cleaned, "Yes");
  assert.equal(filterVoiceCaptureTranscript("Hmm", { followUp: true }).accepted, false);
});

test("voiceUiState: maps every combination of manual and hands-free state", () => {
  const manualStates: VoiceUiState[] = [
    "idle",
    "listening",
    "thinking",
    "speaking",
  ];
  const hfStates: HandsFreeState[] = [
    "OFF",
    "WAITING_FOR_WAKE",
    "WAKE_HEARD",
    "RECORDING",
    "SENDING",
    "SPEAKING",
    "FOLLOW_UP",
    "PAUSED",
  ];

  const expectedFromHf: Record<HandsFreeState, VoiceUiState> = {
    OFF: "idle",
    WAITING_FOR_WAKE: "idle",
    WAKE_HEARD: "idle",
    RECORDING: "listening",
    SENDING: "thinking",
    SPEAKING: "speaking",
    FOLLOW_UP: "listening",
    PAUSED: "idle",
  };

  for (const manual of manualStates) {
    for (const hf of hfStates) {
      const expected = manual !== "idle" ? manual : expectedFromHf[hf];
      assert.equal(
        deriveVoiceUiState(manual, hf),
        expected,
        `manual=${manual}, hf=${hf}`
      );
    }
  }
});

test("a) wake-word matcher: matches all configured variants, punctuation, and extra words", () => {
  for (const phrase of WAKE_PHRASES) {
    assert.equal(matchesWakePhrase(phrase), phrase);
    assert.equal(matchesWakePhrase(phrase.toUpperCase()), phrase);
  }

  assert.equal(matchesWakePhrase("hey kural"), "hey kural");
  assert.equal(matchesWakePhrase("Hey, Kural, can you help me"), "hey kural");
  assert.equal(matchesWakePhrase("hey coral"), "hey coral");
  assert.equal(matchesWakePhrase("hey choral"), "hey choral");
  assert.equal(matchesWakePhrase("ok kural"), "ok kural");
  assert.equal(matchesWakePhrase("Umm... okay kural please help"), "okay kural");
  assert.equal(matchesWakePhrase("Namaste, Kural!"), "namaste kural");
  assert.equal(normalizeTranscript("  Hey,  Kural!! "), "hey kural");
});

test("a) wake-word matcher: rejects false positives", () => {
  assert.equal(matchesWakePhrase("they are choral singers"), null);
  assert.equal(matchesWakePhrase("choral singers"), null);
  assert.equal(matchesWakePhrase("Kural is a tamil book"), null);
  assert.equal(matchesWakePhrase("coral reef"), null);
  assert.equal(matchesWakePhrase("hey"), null);
  assert.equal(matchesWakePhrase("Kural"), null);
  assert.equal(matchesWakePhrase("okay then"), null);
});

test("b) recognizer: restarts on 'end' and handles 'no-speech', 'network', 'not-allowed', 'audio-capture'", async () => {
  const instances: MockRec[] = [];
  let wakeCount = 0;
  let permMsg = "";
  let netMsg = "";
  let audioMsg = "";

  const controller = createWakeWordController({
    recognitionFactory: () => makeMockRec(instances),
    restartBaseMs: 20,
    restartMaxMs: 60,
    maxNetworkRetries: 2,
    debounceMs: 500,
    onWake: () => {
      wakeCount += 1;
      controller.stop();
    },
    onPermissionDenied: (m) => {
      permMsg = m;
    },
    onNetworkPaused: (m) => {
      netMsg = m;
    },
    onAudioCaptureError: (m) => {
      audioMsg = m;
    },
  });

  controller.start();
  assert.equal(instances.length, 1);
  assert.equal(instances[0].continuous, true);
  assert.equal(instances[0].interimResults, true);
  assert.equal(instances[0].lang, "en-IN");
  assert.equal(instances[0].maxAlternatives, 5);

  // Simulate "end" event -> should restart automatically
  instances[0].onend?.();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(instances.length, 2);

  // Simulate "no-speech" + "end" -> should restart quietly without fatal error
  instances[1].onerror?.({ error: "no-speech" });
  instances[1].onend?.();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(instances.length, 3);
  assert.equal(permMsg, "");
  assert.equal(netMsg, "");

  // Simulate "network" retries exceeding maxNetworkRetries (2)
  instances[2].onerror?.({ error: "network" });
  await new Promise((r) => setTimeout(r, 85));
  assert.equal(instances.length, 4);
  instances[3].onerror?.({ error: "network" });
  await new Promise((r) => setTimeout(r, 85));
  assert.equal(instances.length, 5);
  instances[4].onerror?.({ error: "network" });
  assert.equal(netMsg, "Hands-free paused, check your internet");
  assert.equal(controller.isRunning(), false);

  // Simulate "not-allowed"
  controller.start();
  const idxPerm = instances.length - 1;
  instances[idxPerm].onerror?.({ error: "not-allowed" });
  assert.match(permMsg, /permission was denied/i);
  assert.equal(controller.isRunning(), false);

  // Simulate "audio-capture"
  controller.start();
  const idxAudio = instances.length - 1;
  instances[idxAudio].onerror?.({ error: "audio-capture" });
  assert.equal(audioMsg, "No microphone found");
  assert.equal(controller.isRunning(), false);

  // Simulate wake trigger on alternative index 2 (maxAlternatives = 5)
  controller.start();
  const idxWake = instances.length - 1;
  instances[idxWake].onresult?.({
    resultIndex: 0,
    results: [
      {
        isFinal: false,
        length: 3,
        0: { transcript: "hey curl" },
        1: { transcript: "hey cruel" },
        2: { transcript: "Hey Kural" },
      },
    ],
  });
  assert.equal(wakeCount, 1);
  assert.equal(controller.isRunning(), false);
});

test("1) state machine: WAITING_FOR_WAKE -> WAKE_HEARD -> RECORDING -> SENDING -> SPEAKING -> FOLLOW_UP -> WAITING_FOR_WAKE with zero overlap", async () => {
  const states: HandsFreeState[] = [];
  let recognizerActive = false;
  let recorderActive = false;
  let overlapDetected = false;
  const instances: MockRec[] = [];

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    preRecordDelayMs: 10,
    postSpeakDelayMs: 10,
    followUpSeconds: 1,
    playChime: async () => {},
    recognitionFactory: () => {
      const inst: MockRec = {
        continuous: false,
        interimResults: false,
        lang: "",
        maxAlternatives: 1,
        onresult: null,
        onerror: null,
        onend: null,
        start() {
          recognizerActive = true;
          if (recorderActive) overlapDetected = true;
        },
        stop() {
          recognizerActive = false;
        },
        abort() {
          recognizerActive = false;
          this.onend?.();
        },
      };
      instances.push(inst);
      return inst;
    },
    startRecorder: async (opts) => {
      assert.equal(
        recognizerActive,
        false,
        "Recognizer must be stopped before recorder starts"
      );
      recorderActive = true;
      if (recognizerActive) overlapDetected = true;

      const isFollowUp = states[states.length - 1] === "FOLLOW_UP";
      setTimeout(() => {
        recorderActive = false;
        if (isFollowUp) {
          opts.onComplete({
            wavBlob: new Blob([], { type: "audio/wav" }),
            speechDetected: false,
            reason: "no-speech",
          });
        } else {
          opts.onComplete({
            wavBlob: new Blob([new Uint8Array(4096)], { type: "audio/wav" }),
            speechDetected: true,
            reason: "silence",
          });
        }
      }, 15);

      return {
        stop: async () => {
          recorderActive = false;
        },
        abort: async () => {
          recorderActive = false;
        },
      };
    },
    sendAudio: async () => ({
      ok: true,
      reply: "You have the right to wages.",
    }),
    sendTextQuestion: async () => ({ ok: true, reply: "Text fallback reply" }),
    speakReply: async () => {
      assert.equal(
        recognizerActive,
        false,
        "Recognizer must stay stopped while speaking"
      );
    },
    onSnapshot: (snap) => {
      if (states[states.length - 1] !== snap.state) {
        states.push(snap.state);
      }
    },
  });

  machine.turnOn();
  assert.equal(states[0], "WAITING_FOR_WAKE");
  assert.equal(recognizerActive, true);

  // Trigger wake phrase
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "hey kyr" } }],
  });

  await new Promise((r) => setTimeout(r, 150));

  assert.equal(overlapDetected, false);
  assert.deepEqual(states, [
    "WAITING_FOR_WAKE",
    "WAKE_HEARD",
    "RECORDING",
    "SENDING",
    "SPEAKING",
    "FOLLOW_UP",
    "WAITING_FOR_WAKE",
  ]);

  await machine.turnOff();
  assert.equal(machine.getSnapshot().state, "OFF");
});

test("2) state machine: NotReadableError pauses with busy mic message", async () => {
  const instances: MockRec[] = [];
  let lastSnap: HandsFreeSnapshot | null = null;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    preRecordDelayMs: 5,
    postSpeakDelayMs: 5,
    playChime: async () => {},
    recognitionFactory: () => makeMockRec(instances),
    startRecorder: async () => {
      const err = new Error("Could not start audio source");
      err.name = "NotReadableError";
      throw err;
    },
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async () => {},
    onSnapshot: (snap) => {
      lastSnap = snap;
    },
  });

  machine.turnOn();
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hey kyr" } }],
  });

  await new Promise((r) => setTimeout(r, 40));
  assert.ok(lastSnap);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "PAUSED");
  assert.equal((lastSnap as HandsFreeSnapshot).pauseReason, "mic-busy");
  assert.match(
    (lastSnap as HandsFreeSnapshot).statusMessage || "",
    /Zoom or Teams/i
  );
  await machine.turnOff();
});

test("3) empty recording shows retry, and 2 failures trigger browser voice fallback", async (t) => {
  const instances: MockRec[] = [];
  let lastSnap: HandsFreeSnapshot | null = null;
  let browserFallbackUsed = false;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "hi-IN",
    preRecordDelayMs: 5,
    postSpeakDelayMs: 10,
    playChime: async () => {},
    recognitionFactory: () => makeMockRec(instances),
    startRecorder: async (opts) => {
      setTimeout(() => {
        opts.onComplete({
          wavBlob: new Blob([new Uint8Array(100)], { type: "audio/wav" }),
          speechDetected: false,
          reason: "no-speech",
        });
      }, 10);
      return { stop: async () => {}, abort: async () => {} };
    },
    requestBrowserSpeech: async (lang) => {
      browserFallbackUsed = true;
      assert.equal(lang, "hi-IN");
      return "मेरा वेतन नहीं मिला";
    },
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async (t) => ({ ok: true, reply: `Reply for ${t}` }),
    speakReply: async () => {},
    onSnapshot: (snap) => {
      lastSnap = snap;
    },
  });

  machine.turnOn();
  t.after(() => machine.turnOff());
  // First wake -> empty recording -> visible retry & WAITING_FOR_WAKE
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hey kyr" } }],
  });
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(lastSnap);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "WAITING_FOR_WAKE");
  assert.equal((lastSnap as HandsFreeSnapshot).captureNotice, "retry");

  // Second wake -> empty recording -> still returns to WAITING_FOR_WAKE
  instances[1].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hey kyr" } }],
  });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal((lastSnap as HandsFreeSnapshot).state, "WAITING_FOR_WAKE");

  // Third wake -> 2 consecutive empty captures triggers browser SpeechRecognition fallback
  instances[2].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hey kyr" } }],
  });
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(browserFallbackUsed, true);
  await machine.turnOff();
});

test("a server 402 switches to browser capture and an empty result shows retry", async (t) => {
  const instances: MockRec[] = [];
  const notices: HandsFreeSnapshot["captureNotice"][] = [];
  let serverRequests = 0;
  let browserRequests = 0;
  let submissions = 0;
  t.mock.method(globalThis, "fetch", async () => {
    serverRequests++;
    return Response.json({ fallback: true, reason: "payment_required" }, { status: 402 });
  });

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    recognitionFactory: () => makeMockRec(instances),
    playChime: async () => {},
    startRecorder: async (options) => ({
      stop: async () => options.onComplete({
        wavBlob: new Blob([new Uint8Array(4096)]),
        speechDetected: true,
        reason: "manual-stop",
        audioDurationMs: 2000,
      }),
      abort: async () => {},
    }),
    sendAudio: async (blob, turn, signal) => {
      const result = await transcribeVoiceTurn(blob, turn, signal);
      return { ok: Boolean(result), needsBrowser: !result };
    },
    requestBrowserSpeech: async () => {
      browserRequests++;
      return "";
    },
    sendTextQuestion: async () => {
      submissions++;
      return { ok: true };
    },
    speakReply: async () => {},
    onSnapshot: (snapshot) => notices.push(snapshot.captureNotice),
  });
  t.after(() => machine.turnOff());
  machine.turnOn();
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hey kural" } }],
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(machine.getSnapshot().state, "RECORDING");
  await machine.handleVisibilityChange(true);
  await machine.stopRecording();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(notices.includes("repeat"));
  assert.equal(machine.getSnapshot().captureNotice, "retry");
  assert.equal(machine.getSnapshot().state, "WAITING_FOR_WAKE");
  assert.equal(serverRequests, 1);
  assert.equal(browserRequests, 1);
  assert.equal(submissions, 0);
});

test("4) tab hidden pauses and tab visible resumes automatically when mic permission is granted", async () => {
  const instances: MockRec[] = [];
  let lastSnap: HandsFreeSnapshot | null = null;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    checkMicPermission: async () => "granted",
    recognitionFactory: () => makeMockRec(instances),
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async () => {},
    onSnapshot: (snap) => {
      lastSnap = snap;
    },
  });

  machine.turnOn();
  assert.ok(lastSnap);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "WAITING_FOR_WAKE");

  await machine.handleVisibilityChange(true);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "PAUSED");
  assert.equal((lastSnap as HandsFreeSnapshot).pauseReason, "tab-hidden");
  assert.equal(
    (lastSnap as HandsFreeSnapshot).statusMessage,
    "Hands-free paused"
  );

  await machine.handleVisibilityChange(false);
  assert.equal((lastSnap as HandsFreeSnapshot).state, "WAITING_FOR_WAKE");
  assert.equal((lastSnap as HandsFreeSnapshot).pauseReason, null);
  await machine.turnOff();
});

test("4b) tab hidden does not cut off active listening/recording after wake word", async () => {
  const instances: MockRec[] = [];
  let stopCalled = false;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    preRecordDelayMs: 5,
    checkMicPermission: async () => "granted",
    recognitionFactory: () => makeMockRec(instances),
    startRecorder: async () => ({
      stop: async () => {
        stopCalled = true;
      },
      abort: async () => {
        stopCalled = true;
      },
    }),
    sendAudio: async () => ({ ok: true, reply: "ok" }),
    sendTextQuestion: async () => ({ ok: true, reply: "ok" }),
    speakReply: async () => {},
    onSnapshot: () => {},
  });

  machine.turnOn();
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "hey kural" } }],
  });

  await new Promise((r) => setTimeout(r, 30));
  assert.equal(machine.getSnapshot().state, "RECORDING");

  await machine.handleVisibilityChange(true);
  assert.equal(machine.getSnapshot().state, "RECORDING");
  assert.equal(machine.getSnapshot().pauseReason, null);
  assert.equal(stopCalled, false);

  await machine.handleVisibilityChange(false);
  assert.equal(machine.getSnapshot().state, "RECORDING");
  await machine.turnOff();
});

test("4c) follow-up capture uses shorter ignoreInitialMs and minSpeechMs for short confirmations", async () => {
  const instances: MockRec[] = [];
  const recorderOpts: Array<{ ignoreInitialMs?: number; minSpeechMs?: number }> = [];

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    preRecordDelayMs: 5,
    postSpeakDelayMs: 5,
    followUpSeconds: 1,
    checkMicPermission: async () => "granted",
    recognitionFactory: () => makeMockRec(instances),
    startRecorder: async (opts) => {
      recorderOpts.push({
        ignoreInitialMs: opts.ignoreInitialMs,
        minSpeechMs: opts.minSpeechMs,
      });
      setTimeout(() => {
        if (recorderOpts.length === 1) {
          opts.onComplete({
            wavBlob: new Blob([new Uint8Array(4096)], { type: "audio/wav" }),
            speechDetected: true,
            reason: "silence",
          });
        } else {
          opts.onComplete({
            wavBlob: new Blob([], { type: "audio/wav" }),
            speechDetected: false,
            reason: "no-speech",
          });
        }
      }, 10);
      return {
        stop: async () => {},
        abort: async () => {},
      };
    },
    sendAudio: async () => ({
      ok: true,
      reply: "I heard M H P U. Say yes to confirm.",
      continueFollowUp: true,
    }),
    sendTextQuestion: async () => ({ ok: true, reply: "ok" }),
    speakReply: async () => {},
    onSnapshot: () => {},
  });

  machine.turnOn();
  instances[0].onresult?.({
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "hey kural" } }],
  });

  await new Promise((r) => setTimeout(r, 120));
  assert.equal(recorderOpts.length, 2);
  assert.equal(recorderOpts[0].ignoreInitialMs, undefined);
  assert.equal(recorderOpts[1].ignoreInitialMs, 150);
  assert.equal(recorderOpts[1].minSpeechMs, 80);
  await machine.turnOff();
});

test("4d) rapid turnOff then turnOn waits for wake abort before restarting", async () => {
  const events: string[] = [];
  let activeRecognizers = 0;
  let overlapOnRestart = false;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    checkMicPermission: async () => "granted",
    recognitionFactory: () => {
      const inst: MockRec = {
        continuous: true,
        interimResults: true,
        lang: "en-IN",
        maxAlternatives: 5,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {
          activeRecognizers += 1;
          if (activeRecognizers > 1) overlapOnRestart = true;
          events.push("start");
        },
        stop: () => {
          activeRecognizers = Math.max(0, activeRecognizers - 1);
          events.push("stop");
        },
        abort: () => {
          setTimeout(() => {
            activeRecognizers = Math.max(0, activeRecognizers - 1);
            events.push("abort-end");
            inst.onend?.();
          }, 25);
        },
      };
      return inst;
    },
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async () => {},
    onSnapshot: () => {},
  });

  machine.turnOn();
  assert.equal(machine.getSnapshot().state, "WAITING_FOR_WAKE");
  assert.deepEqual(events, ["start"]);

  // Rapidly toggle off then back on without awaiting turnOff
  const offPromise = machine.turnOff();
  machine.turnOn();
  assert.equal(machine.getSnapshot().state, "WAITING_FOR_WAKE");

  await offPromise;
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(overlapOnRestart, false);
  assert.deepEqual(events, ["start", "abort-end", "start"]);
  await machine.turnOff();
});

test("c) microphone stream tracks are stopped and released when recording stops", async () => {
  let trackStopped = false;
  let audioCtxClosed = false;

  const fakeStream = {
    getTracks: () => [
      {
        stop: () => {
          trackStopped = true;
        },
      },
    ],
  };

  class FakeAudioContext {
    sampleRate = 16000;
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} };
    }
    createScriptProcessor() {
      return { onaudioprocess: null, connect() {}, disconnect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 1024,
        connect() {},
        disconnect() {},
        getFloatTimeDomainData() {},
      };
    }
    async close() {
      audioCtxClosed = true;
    }
  }

  const origNav = globalThis.navigator;
  const origWin = globalThis.window;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => fakeStream,
      },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      AudioContext: FakeAudioContext,
    },
  });

  try {
    const handle = await startWavRecording(() => {});
    assert.equal(trackStopped, false);
    const blob = await handle.stop();
    assert.equal(trackStopped, true);
    assert.equal(audioCtxClosed, true);
    assert.equal(blob.type, "audio/wav");
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: origNav,
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: origWin,
    });
  }
});
