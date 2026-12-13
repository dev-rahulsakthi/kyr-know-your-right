import test from "node:test";
import assert from "node:assert/strict";
import {
  resetSpokenMessageDedupe,
  speakText,
  splitSentencesForTts,
} from "../src/lib/speech-client";
import {
  classifySarvamHttpStatus,
  humanReasonForSarvamFailure,
  mapToSarvamLanguageCode,
} from "../src/lib/sarvam";

function setupMockBrowserAudio() {
  let browserSpeakCalls = 0;
  let audioPlayCalls = 0;
  let cancelCalls = 0;

  class FakeUtt {
    lang = "";
    voice: unknown = null;
    rate = 1;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(public text: string) {}
  }

  class FakeAudio {
    src = "";
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    load() {}
    pause() {}
    set currentTime(_v: number) {}
    play() {
      audioPlayCalls++;
      setTimeout(() => this.onended?.(), 5);
      return Promise.resolve();
    }
  }

  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeUtt;
  (globalThis as Record<string, unknown>).Audio = FakeAudio;
  (globalThis as Record<string, unknown>).URL = {
    createObjectURL: () => "blob:mock",
    revokeObjectURL: () => {},
  };
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      cancel: () => {
        cancelCalls++;
      },
      resume: () => {},
      getVoices: () => [{ lang: "en-IN", name: "TestVoice", voiceURI: "v1", localService: true }],
      speak: (u: { onend?: () => void }) => {
        browserSpeakCalls++;
        setTimeout(() => u.onend?.(), 5);
      },
    },
    SpeechSynthesisUtterance: FakeUtt,
  };

  return {
    getCounts: () => ({ browserSpeakCalls, audioPlayCalls, cancelCalls }),
  };
}

test("mapToSarvamLanguageCode supports all 7 KYR languages and falls back safely", () => {
  for (const code of ["en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN", "mr-IN", "bn-IN"]) {
    assert.equal(mapToSarvamLanguageCode(code), code);
  }
  assert.equal(mapToSarvamLanguageCode("xx-XX"), "en-IN");
});

test("Vertex TTS success plays server audio once and does not fall back to device voice", async () => {
  resetSpokenMessageDedupe();
  const prevFetch = globalThis.fetch;
  const mock = setupMockBrowserAudio();
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ audios: ["UklGRg=="] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;

  try {
    const res = await speakText("Namaste, this is a test.", "en-IN", true, "female", 1.0, undefined, "s-ok");
    assert.equal(res.usedFallback, false);
    assert.equal(res.providerErrorReason, undefined);
    assert.equal(mock.getCounts().audioPlayCalls, 1);
    assert.equal(mock.getCounts().browserSpeakCalls, 0);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("Server 401, 429, timeout, and bad response each fall back once with the right reason", async () => {
  const cases: Array<{
    name: string;
    fetcher: typeof fetch;
    expectedReason: string;
    expectedSnippet: RegExp;
  }> = [
    {
      name: "401",
      fetcher: (async () =>
        new Response(JSON.stringify({ reason: "auth" }), { status: 401 })) as typeof fetch,
      expectedReason: "auth",
      expectedSnippet: /key invalid/i,
    },
    {
      name: "429",
      fetcher: (async () =>
        new Response(JSON.stringify({ reason: "rate_limited" }), { status: 429 })) as typeof fetch,
      expectedReason: "rate_limited",
      expectedSnippet: /limit reached/i,
    },
    {
      name: "timeout",
      fetcher: (async () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }) as typeof fetch,
      expectedReason: "timeout",
      expectedSnippet: /timed out/i,
    },
    {
      name: "bad_response",
      fetcher: (async () =>
        new Response("not-json", { status: 200 })) as typeof fetch,
      expectedReason: "decode_failure",
      expectedSnippet: /decoded/i,
    },
  ];

  const prevFetch = globalThis.fetch;
  try {
    for (const tc of cases) {
      resetSpokenMessageDedupe();
      const mock = setupMockBrowserAudio();
      globalThis.fetch = tc.fetcher;
      const res = await speakText("Test fallback", "en-IN", true, "female", 1.0, undefined, `m-${tc.name}`);
      assert.equal(res.usedFallback, true, `${tc.name} should fall back`);
      assert.equal(res.providerErrorReason, tc.expectedReason);
      assert.match(humanReasonForSarvamFailure(res.providerErrorReason), tc.expectedSnippet);
      assert.equal(mock.getCounts().browserSpeakCalls, 1, `${tc.name} should speak once`);
    }
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("long text exceeding Bulbul v3 limit is chunked cleanly", () => {
  const longText = Array.from({ length: 40 }, (_, i) => `Sentence ${i + 1} with details.`).join(" ");
  const chunks = splitSentencesForTts(longText, 300);
  assert.ok(chunks.length > 1);
  for (const c of chunks) {
    assert.ok(c.length <= 300);
  }
  assert.equal(classifySarvamHttpStatus(429), "rate_limited");
  assert.equal(classifySarvamHttpStatus(401), "auth");
});
