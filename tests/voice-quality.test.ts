import assert from "node:assert/strict";
import test from "node:test";
import {
  splitSentencesForTts, speakText, startBrowserSpeechRecognition, stopSpeaking,
} from "../src/lib/speech-client";
import {
  createRmsVad,
  VAD_MAX_ONSET_THRESHOLD,
  VAD_SAMPLE_INTERVAL_MS,
} from "../src/lib/audio-recorder";
import {
  getCountdownState,
  getWakeEngineLabelKey,
} from "../src/lib/voice-countdown";

function simulateMic(options?: Parameters<typeof createRmsVad>[0]) {
  const vad = createRmsVad(options);
  let elapsed = 0;
  return (rms: number, duration: number) =>
    Array.from({ length: duration / VAD_SAMPLE_INTERVAL_MS }, () => {
      elapsed += VAD_SAMPLE_INTERVAL_MS;
      return vad.sample(rms, elapsed);
    });
}

test("a long open question survives a 1.2-second pause and endpoints within 2.5 seconds of silence", () => {
  const sample = simulateMic();
  sample(0.002, 900);
  assert.ok(sample(0.06, 1800).some((frame) => frame.speechOnset));
  assert.ok(sample(0.002, 1200).every((frame) => frame.hanging && !frame.reason));
  assert.ok(sample(0.06, 800).every((frame) => !frame.hanging && !frame.reason));
  const trailing = sample(0.002, 2500);
  assert.ok(trailing.some((frame) => frame.reason === "silence"));
});

test("an early pause gets extra time and soft trailing speech keeps the turn open", () => {
  const sample = simulateMic();
  sample(0.004, 900);
  assert.ok(sample(0.06, 900).some((frame) => frame.speechOnset));
  assert.ok(sample(0.009, 300).every((frame) => !frame.hanging));
  assert.ok(sample(0.002, 2250).every((frame) => !frame.reason));
  assert.equal(sample(0.002, 150).at(-1)?.reason, "silence");
});

test("a short follow-up confirmation endpoints in under one second", () => {
  const sample = simulateMic({ followUp: true });
  sample(0.001, 900);
  assert.ok(sample(0.05, 300).some((frame) => frame.speechOnset));
  assert.ok(sample(0.001, 750).every((frame) => !frame.reason));
  assert.equal(sample(0.001, 100).at(-1)?.reason, "silence");
});

test("calibration skips the AGC ramp and caps the adaptive onset threshold", () => {
  const sample = simulateMic({ volumeThreshold: 0.05 });
  for (const rms of [0.005, 0.02, 0.04, 0.08, 0.074, 0.062, 0.03]) {
    assert.equal(sample(rms, 50)[0].calibration, undefined);
  }
  const frame = sample(0.018, 400).at(-1);
  assert.ok(frame?.calibration);
  assert.ok(Math.abs(frame.calibration.noiseFloor - 0.018) < 0.0001);
  assert.equal(frame.calibration.threshold, VAD_MAX_ONSET_THRESHOLD);
  assert.ok(sample(0.03, 500).some((frame) => frame.speechOnset));
});

test("continuous browser fallback keeps final segments across an early onend", async (t) => {
  let elapsed = 0;
  t.mock.method(performance, "now", () => elapsed);
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const advance = (ms: number) => {
    elapsed += ms;
    t.mock.timers.tick(ms);
  };
  let recognizer: MockRecognition;
  class MockRecognition {
    processLocally = false;
    continuous = false;
    interimResults = false;
    onend?: () => void;
    onspeechstart?: () => void;
    onspeechend?: () => void;
    onresult?: (event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
    starts = 0;
    constructor() { recognizer = this; }
    start() { this.starts++; }
    stop() { this.onend?.(); }
    abort() {}
  }
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { SpeechRecognition: MockRecognition },
  });
  const results: string[] = [];
  const errors: string[] = [];
  const handle = startBrowserSpeechRecognition(
    "en-IN", (text) => results.push(text), (error) => errors.push(error),
  );
  t.after(() => {
    handle.abort();
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  await Promise.resolve();
  assert.equal(recognizer!.processLocally, true);
  assert.equal(recognizer!.continuous, true);
  assert.equal(recognizer!.interimResults, true);
  recognizer!.onspeechstart?.();
  advance(1700);
  recognizer!.onresult?.({ results: [{ isFinal: true, 0: { transcript: "How can I" } }] });
  recognizer!.onspeechend?.();
  recognizer!.onend?.();
  advance(1200);
  assert.equal(recognizer!.starts, 2);
  assert.deepEqual(results, []);
  recognizer!.onspeechstart?.();
  advance(650);
  recognizer!.onresult?.({ results: [{ isFinal: true, 0: { transcript: "file a complaint?" } }] });
  recognizer!.onspeechend?.();
  advance(2500);
  assert.deepEqual(errors, []);
  assert.deepEqual(results, ["How can I file a complaint?"]);
});

test("browser fallback refuses recognition that cannot run on-device", async (t) => {
  let starts = 0;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { SpeechRecognition: class { start() { starts++; } } },
  });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const failure = await new Promise<string>((resolve, reject) => {
    startBrowserSpeechRecognition("en-IN", () => reject(new Error("unexpected transcript")), resolve);
  });
  assert.equal(failure, "local-recognition-unavailable");
  assert.equal(starts, 0);
});

test("splitSentencesForTts splits English, Hindi danda, and preserves abbreviations/decimals", () => {
  const en = splitSentencesForTts(
    "Dr. Rao filed under Sec. 144 for Rs. 1.5 lakh. Next hearing is Monday! Is that clear?"
  );
  assert.deepEqual(en, [
    "Dr. Rao filed under Sec. 144 for Rs. 1.5 lakh.",
    "Next hearing is Monday!",
    "Is that clear?",
  ]);

  const hi = splitSentencesForTts(
    "यह एक उदाहरण है। दूसरा वाक्य यहाँ है। क्या यह ठीक है?"
  );
  assert.deepEqual(hi, [
    "यह एक उदाहरण है।",
    "दूसरा वाक्य यहाँ है।",
    "क्या यह ठीक है?",
  ]);

  const long = "a".repeat(3000);
  const chunks = splitSentencesForTts(long, 2500);
  assert.equal(chunks.length, 2);
  assert.ok(chunks.every((c) => c.length <= 2500));
});

test("speakText pipelines sentences and cancels queue immediately on stopSpeaking()", async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = (async () => {
    fetchCount++;
    if (fetchCount === 1) {
      // Cancel before playback of sentence 1 finishes
      stopSpeaking();
    }
    return new Response(JSON.stringify({ audios: ["AAAA"] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const res = await speakText(
      "First sentence. Second sentence. Third sentence.",
      "en-IN",
      true
    );
    assert.equal(res.usedFallback, false);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("getCountdownState triggers at 20s and announces 10 seconds left", () => {
  const early = getCountdownState(19, true);
  assert.equal(early.showCountdown, false);
  assert.equal(early.announceTenSecondsLeft, false);

  const at20 = getCountdownState(20, true);
  assert.equal(at20.showCountdown, true);
  assert.equal(at20.secondsLeft, 10);
  assert.equal(at20.announceTenSecondsLeft, true);

  const at29 = getCountdownState(29, true);
  assert.equal(at29.showCountdown, true);
  assert.equal(at29.secondsLeft, 1);
  assert.equal(at29.announceTenSecondsLeft, false);

  const stopped = getCountdownState(25, false);
  assert.equal(stopped.showCountdown, false);
});

test("getWakeEngineLabelKey maps all engine states", () => {
  assert.equal(getWakeEngineLabelKey("picovoice"), "settings.enginePicovoice");
  assert.equal(getWakeEngineLabelKey("browser"), "settings.engineBrowser");
  assert.equal(getWakeEngineLabelKey("unavailable"), "settings.engineUnavailable");
});
