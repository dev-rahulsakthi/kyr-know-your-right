import test from "node:test";
import assert from "node:assert/strict";
import {
  createWakeWordController,
  filterHandsFreeTranscript,
  matchesWakePhraseFuzzy,
  SpeechRecognitionInstanceLike,
  type WakeDebugLogEntry,
} from "../src/lib/wake-word";
import { createHandsFreeMachine } from "../src/lib/hands-free-machine";

const FUZZY_POSITIVES = [
  "hey kural",
  "hey kuril",
  "hey curl",
  "hey coral",
  "hey choral",
  "hey corral",
  "hey carl",
  "hey cural",
  "hey kurl",
  "hey kooral",
  "hay kural",
  "ok kural",
  "okay kural",
  "hello kural",
  "hey kyr",
  "hi kural",
  "he kural",
  "ay kural",
  "hey kuraal",
  "okay kyr",
  "hey kural what are my rights",
];

const FUZZY_NEGATIVES = [
  "they care",
  "hey there",
  "hey call me",
  "okay let us start",
  "how to get a refund",
  "good morning",
  "hey car",
  "hey cool",
  "tell me about kural",
  "kural is good",
  "what is my case status",
  "i need a lawyer",
  "can you help me",
  "please check my records",
  "listen carefully",
  "one two three four five six hey kural", // beyond 6-word cap
];

const INDIC_POSITIVES = [
  "हे कुरल",
  "हे कुराल",
  "हेय कुरल",
  "ஹே குறள்",
  "ஹே குரல்",
  "ஹேய் குறள்",
  "হে কুরাল",
  "হেই কুরাল",
];

test("matchesWakePhraseFuzzy: 21 positives, 16 negatives (including 6-word cap), and 8 Indic variants", () => {
  assert.ok(FUZZY_POSITIVES.length >= 20);
  assert.ok(FUZZY_NEGATIVES.length >= 15);

  for (const phrase of FUZZY_POSITIVES) {
    assert.ok(
      matchesWakePhraseFuzzy(phrase) !== null,
      `Expected fuzzy match for: "${phrase}"`
    );
  }
  for (const phrase of FUZZY_NEGATIVES) {
    assert.equal(
      matchesWakePhraseFuzzy(phrase),
      null,
      `Expected NO fuzzy match for: "${phrase}"`
    );
  }
  for (const phrase of INDIC_POSITIVES) {
    assert.ok(
      matchesWakePhraseFuzzy(phrase) !== null,
      `Expected Indic match for: "${phrase}"`
    );
  }
});

test("createWakeWordController matches 3rd alternative and interim results", () => {
  const instances: SpeechRecognitionInstanceLike[] = [];
  const woken: string[] = [];

  const ctrl = createWakeWordController({
    recognitionFactory: () => {
      const inst: SpeechRecognitionInstanceLike = {
        continuous: false,
        interimResults: false,
        lang: "",
        maxAlternatives: 1,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {},
        stop: () => {},
        abort: () => {},
      };
      instances.push(inst);
      return inst;
    },
    onWake: (m) => woken.push(m),
    onPermissionDenied: () => {},
    onAudioCaptureError: () => {},
    onNetworkPaused: () => {},
    debounceMs: 2000,
  });

  ctrl.start();
  assert.equal(instances.length, 1);
  assert.equal(instances[0].interimResults, true);
  assert.equal(instances[0].maxAlternatives, 5);

  // Fire interim result where match is only in the 3rd alternative (index 2)
  instances[0].onresult?.({
    resultIndex: 0,
    results: [
      Object.assign(
        [
          { transcript: "hello" },
          { transcript: "hey there" },
          { transcript: "hey coral" },
        ],
        { isFinal: false, length: 3 }
      ),
    ],
  });

  assert.equal(woken.length, 1);
  assert.equal(woken[0], "hey coral");
  ctrl.stop();
});

test("createWakeWordController matches split 'hey' + 'kural' across adjacent results", () => {
  const woken: string[] = [];
  const instances: SpeechRecognitionInstanceLike[] = [];

  const ctrl = createWakeWordController({
    recognitionFactory: () => {
      const inst: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        lang: "en-IN",
        maxAlternatives: 5,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {},
        stop: () => {},
        abort: () => {},
      };
      instances.push(inst);
      return inst;
    },
    onWake: (p) => woken.push(p),
    onPermissionDenied: () => {},
    onAudioCaptureError: () => {},
    onNetworkPaused: () => {},
  });

  ctrl.start();
  instances[0].onresult?.({
    resultIndex: 1,
    results: [
      Object.assign([{ transcript: "hey" }], { isFinal: true, length: 1 }),
      Object.assign([{ transcript: "kural" }], { isFinal: false, length: 1 }),
    ],
  });

  assert.equal(woken.length, 1);
  assert.equal(woken[0], "hey kural");
  ctrl.stop();
});

test("hands-free machine transitions WAITING_FOR_WAKE -> WAKE_HEARD -> RECORDING -> SENDING -> SPEAKING -> WAITING_FOR_WAKE", async () => {
  const states: string[] = [];
  let wakeCb: (() => void) | null = null;
  let resolveSpeak!: () => void;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    sendAudio: async () => ({ ok: true, reply: "Here is your answer." }),
    sendTextQuestion: async () => ({ ok: true, reply: "Here is your answer." }),
    speakReply: () =>
      new Promise<void>((resolve) => {
        resolveSpeak = resolve;
      }),
    onSnapshot: (s) => {
      if (states[states.length - 1] !== s.state) {
        states.push(s.state);
      }
    },
    createWakeController: (opts) => {
      wakeCb = () => opts.onWake("hey kural");
      return {
        start: () => {},
        stop: () => {},
        abortAndWaitForEnd: async () => {},
        isRunning: () => false,
      };
    },
    startRecorder: async (opts) => ({
      stop: async () => {
        opts.onComplete({
          wavBlob: new Blob([new Uint8Array(4000)], { type: "audio/wav" }),
          speechDetected: true,
          reason: "silence",
        });
      },
      abort: async () => {},
    }),
    preRecordDelayMs: 0,
    postSpeakDelayMs: 5,
    followUpSeconds: 1,
  });

  machine.turnOn();
  assert.ok(wakeCb);
  (wakeCb as () => void)();

  // Wait for WAKE_HEARD -> RECORDING
  await new Promise((r) => setTimeout(r, 40));
  // Trigger recorder stop -> SENDING -> SPEAKING
  await machine.stopRecording();
  await new Promise((r) => setTimeout(r, 40));
  // Cancel speaking -> WAITING_FOR_WAKE
  machine.cancelSpeakingToWaiting();
  await new Promise((r) => setTimeout(r, 20));

  assert.ok(states.includes("WAITING_FOR_WAKE"));
  assert.ok(states.includes("WAKE_HEARD"));
  assert.ok(states.includes("RECORDING"));
  assert.ok(states.includes("SENDING"));
  assert.ok(states.includes("SPEAKING"));
  assert.equal(states[states.length - 1], "WAITING_FOR_WAKE");
  resolveSpeak?.();
  await machine.turnOff();
});

test("wake recognition handles fused/split Hey Kural, multi-word cross-result boundaries, long stream tails, and one-breath questions", async () => {
  // 1. Fused and split variants
  for (const phrase of [
    "heykural",
    "heykurl",
    "hey ku ral",
    "hey kur al",
    "hey koo ral",
    "hey gurul",
    "hey cruel",
    "a kural",
  ]) {
    assert.ok(
      matchesWakePhraseFuzzy(phrase) !== null,
      `Expected fuzzy wake match for "${phrase}"`
    );
  }

  // 2. Long stream segment (>6 words) ending in Hey Kural + cross-result long previous buffer
  const woken: Array<{ phrase: string; transcript?: string; isFinal?: boolean }> = [];
  const instances: SpeechRecognitionInstanceLike[] = [];
  const events: string[] = [];

  const ctrl = createWakeWordController({
    recognitionFactory: () => {
      const inst: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        lang: "en-IN",
        maxAlternatives: 5,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {},
        stop: () => {},
        abort: () => {},
      };
      instances.push(inst);
      return inst;
    },
    onWake: (phrase, ctx) => woken.push({ phrase, ...ctx }),
    onPermissionDenied: () => {},
    onAudioCaptureError: () => {},
    onNetworkPaused: () => {},
    onEvent: (ev) => events.push(ev),
    debounceMs: 0,
    idleRestartMs: 40,
  });

  ctrl.start();
  // Long continuous segment where background words precede "hey kural"
  instances[0].onresult?.({
    resultIndex: 0,
    results: [
      Object.assign(
        [{ transcript: "one two three four five six hey kural" }],
        { isFinal: false, length: 1 }
      ),
    ],
  });
  assert.equal(woken.length, 1);

  // Cross-result boundary where prevResult has >5 words and match is in alt index 1
  instances[0].onresult?.({
    resultIndex: 1,
    results: [
      Object.assign(
        [
          { transcript: "some earlier ambient words hello" },
          { transcript: "some earlier ambient words hey" },
        ],
        { isFinal: true, length: 2 }
      ),
      Object.assign([{ transcript: "kural" }], { isFinal: false, length: 1 }),
    ],
  });
  assert.equal(woken.length, 2);

  // Idle watchdog restarts silently stalled recognizer
  await new Promise((r) => setTimeout(r, 70));
  assert.ok(events.includes("idle-restart"));
  assert.ok(instances.length >= 2);
  ctrl.stop();

  // 3. One-breath "Hey Kural <question>" finalized on wake skips duplicate recording
  let sentText = "";
  let recordedAfterOneBreath = false;
  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    playChime: async () => {},
    preRecordDelayMs: 0,
    postSpeakDelayMs: 5,
    recognitionFactory: () => {
      const inst: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        lang: "en-IN",
        maxAlternatives: 5,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {},
        stop: () => {},
        abort() {
          this.onend?.();
        },
      };
      instances.push(inst);
      return inst;
    },
    startRecorder: async () => {
      recordedAfterOneBreath = true;
      return { stop: async () => {}, abort: async () => {} };
    },
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async (q) => {
      sentText = q;
      return { ok: true, reply: "Consumer courts handle defective goods.", continueFollowUp: false };
    },
    speakReply: async () => {},
    onSnapshot: () => {},
  });

  machine.turnOn();
  const wakeInst = instances[instances.length - 1];
  wakeInst.onresult?.({
    resultIndex: 0,
    results: [
      Object.assign(
        [{ transcript: "Hey Kural what are my consumer rights" }],
        { isFinal: true, length: 1 }
      ),
    ],
  });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(sentText, "what are my consumer rights");
  assert.equal(recordedAfterOneBreath, false);
  await machine.turnOff();
});

test("first-attempt wake variants (including hi kural, kural, Kannada) and one-breath fraud question", () => {
  for (const variant of [
    "hey kural",
    "he kural",
    "hey cural",
    "hey coral",
    "hey choral",
    "hey kurral",
    "hey gural",
    "hey rural",
    "ok kural",
    "hi kural",
    "kural",
    "हे कुरल",
    "ஹே குறள்",
    "ಹೇ ಕುರಲ್",
  ]) {
    assert.ok(
      matchesWakePhraseFuzzy(variant) !== null,
      `Expected first-attempt match for "${variant}"`
    );
  }

  const stripped = filterHandsFreeTranscript(
    "Hey Kural, someone called pretending to be my bank"
  );
  assert.equal(stripped.accepted, true);
  assert.equal(stripped.cleaned, "someone called pretending to be my bank");
});

test("wake works on first interim result, emits ready + debugLog, and keeps single instance across restarts", async () => {
  const logs: WakeDebugLogEntry[] = [];
  let activeCount = 0;
  let maxConcurrent = 0;
  let currentInst: SpeechRecognitionInstanceLike | null = null;
  let wakeCount = 0;

  const ctrl = createWakeWordController({
    recognitionFactory: () => {
      const inst: SpeechRecognitionInstanceLike = {
        continuous: true,
        interimResults: true,
        lang: "en-IN",
        maxAlternatives: 5,
        onstart: null,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => {
          activeCount++;
          maxConcurrent = Math.max(maxConcurrent, activeCount);
          currentInst = inst;
          inst.onstart?.();
        },
        stop: () => {
          activeCount = Math.max(0, activeCount - 1);
        },
        abort: () => {
          activeCount = Math.max(0, activeCount - 1);
        },
      };
      return inst;
    },
    onWake: () => {
      wakeCount++;
    },
    onPermissionDenied: () => {},
    onAudioCaptureError: () => {},
    onNetworkPaused: () => {},
    debugLog: (e) => logs.push(e),
    restartBaseMs: 10,
    debounceMs: 0,
  });

  ctrl.start();
  assert.equal(ctrl.isReady?.(), true);
  assert.equal(maxConcurrent, 1);

  // First-attempt interim result (isFinal: false)
  currentInst!.onresult?.({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: "hey kural", confidence: 0.9 }], {
        isFinal: false,
        length: 1,
      }),
    ],
  });
  assert.equal(wakeCount, 1);
  assert.ok(logs.some((l) => l.type === "ready"));
  assert.ok(logs.some((l) => l.type === "wake" && l.matched === "hey kural"));

  // Simulate recognition end & restart (< 200ms), then wake again
  currentInst!.onend?.();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(ctrl.isReady?.(), true);
  assert.equal(maxConcurrent, 1);
  currentInst!.onresult?.({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: "hi kural" }], { isFinal: true, length: 1 }),
    ],
  });
  assert.equal(wakeCount, 2);
  ctrl.stop();
});
