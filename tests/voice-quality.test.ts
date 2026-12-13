import assert from "node:assert/strict";
import test from "node:test";
import { splitSentencesForTts, speakText, stopSpeaking } from "../src/lib/speech-client";
import {
  getCountdownState,
  getWakeEngineLabelKey,
} from "../src/lib/voice-countdown";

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
