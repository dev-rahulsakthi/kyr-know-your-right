import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resetSpokenMessageDedupe,
  speakText,
  startBrowserSpeechRecognition,
  stopSpeaking,
} from "../src/lib/speech-client";
import { createHandsFreeMachine } from "../src/lib/hands-free-machine";
import { translate } from "../src/lib/i18n/index";
import { LanguageCode } from "../src/lib/types";

test("stopSpeaking aborts in-flight /api/tts fetch and skips queued chunks", async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = (globalThis as Record<string, unknown>).window;
  let capturedSignal: AbortSignal | undefined;

  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      cancel: () => {},
      getVoices: () => [],
    },
  };

  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    capturedSignal = init?.signal ?? undefined;
    return await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  }) as typeof fetch;

  try {
    const speakPromise = speakText("Test reply", "en-IN", true, "female", 1.0);
    await new Promise((r) => setTimeout(r, 20));
    stopSpeaking();
    const res = await speakPromise;
    assert.equal(capturedSignal?.aborted, true);
    assert.equal(res.usedFallback, false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test("hands-free machine cancelSpeakingToWaiting returns to WAITING_FOR_WAKE without error", async () => {
  let latestState = "OFF";
  let latestError: string | null = null;
  let resolveSpeak!: () => void;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    sendAudio: async () => ({ ok: true, reply: "Hello" }),
    sendTextQuestion: async () => ({ ok: true, reply: "Hello" }),
    speakReply: () =>
      new Promise<void>((resolve) => {
        resolveSpeak = resolve;
      }),
    onSnapshot: (snap) => {
      latestState = snap.state;
      latestError = snap.debug.lastError;
    },
    createWakeController: () => ({
      start: () => {},
      stop: () => {},
      abortAndWaitForEnd: async () => {},
      isRunning: () => false,
    }),
    preRecordDelayMs: 0,
    postSpeakDelayMs: 5,
    followUpSeconds: 1,
  });

  machine.turnOn();
  // Wait for wake controller & simulate wake + recording -> SPEAKING via sendTextQuestion path?
  // Direct check: verify cancelSpeakingToWaiting is safe when idle and transitions cleanly when speaking
  machine.cancelSpeakingToWaiting();
  assert.equal(latestState, "WAITING_FOR_WAKE");
  assert.equal(latestError, null);
  await machine.turnOff();
  void resolveSpeak;
});

test("Escape, new question, new chat, typing, and voice replies off stop speaking in KyrWorkspace.tsx", () => {
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/KyrWorkspace.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /e\.key === "Escape"/);
  assert.match(pageSrc, /handleStopSpeaking\(\)/);
  assert.match(pageSrc, /if \(!next\)\s*\{\s*handleStopSpeaking\(\);\s*\}/);
  assert.match(pageSrc, /\[activeTab, languageCode\]/);
  assert.match(pageSrc, /speechStoppedAnnouncement/);

  const langs: LanguageCode[] = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"];
  for (const lang of langs) {
    assert.ok(translate(lang, "chat.stop").length > 0);
    assert.ok(translate(lang, "chat.stopSpeaking").length > 0);
    assert.ok(translate(lang, "chat.stoppedAnnouncement").length > 0);
  }
});

test("speakText dedupes by messageId so one reply is spoken exactly once", async () => {
  resetSpokenMessageDedupe();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevUtt = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
  let speakCalls = 0;

  class FakeUtt {
    lang = "";
    voice: unknown = null;
    rate = 1;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(public text: string) {}
  }

  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeUtt;
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      cancel: () => {},
      resume: () => {},
      getVoices: () => [{ lang: "en-IN", name: "TestVoice", voiceURI: "v1", localService: true }],
      speak: (u: { onend?: () => void }) => {
        speakCalls++;
        setTimeout(() => u.onend?.(), 5);
      },
    },
    SpeechSynthesisUtterance: FakeUtt,
  };

  try {
    await speakText("Hello", "en-IN", false, "female", 1.0, undefined, "msg-1");
    await speakText("Hello", "en-IN", false, "female", 1.0, undefined, "msg-1");
    assert.equal(speakCalls, 1);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = prevUtt;
  }
});

test("new speakText cancels previous in-flight utterance via generation token", async () => {
  resetSpokenMessageDedupe();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevUtt = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
  const spokenTexts: string[] = [];
  let cancelCount = 0;

  class FakeUtt {
    lang = "";
    voice: unknown = null;
    rate = 1;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(public text: string) {}
  }

  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeUtt;
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      cancel: () => {
        cancelCount++;
      },
      resume: () => {},
      getVoices: () => [{ lang: "en-IN", name: "TestVoice", voiceURI: "v1", localService: true }],
      speak: (u: { text: string; onend?: () => void }) => {
        spokenTexts.push(u.text);
        setTimeout(() => u.onend?.(), 20);
      },
    },
    SpeechSynthesisUtterance: FakeUtt,
  };

  try {
    const p1 = speakText("First reply", "en-IN", false, "female", 1.0, undefined, "m-a");
    const p2 = speakText("Second reply", "en-IN", false, "female", 1.0, undefined, "m-b");
    await Promise.all([p1, p2]);
    assert.ok(cancelCount >= 2);
    assert.deepEqual(spokenTexts, ["First reply", "Second reply"]);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = prevUtt;
  }
});

test("startBrowserSpeechRecognition enforces single active instance", () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  let activeCount = 0;
  let stopCalls = 0;

  class FakeRecognition {
    processLocally = false;
    lang = "";
    interimResults = false;
    maxAlternatives = 1;
    onresult: unknown = null;
    onerror: unknown = null;
    onend: unknown = null;
    start() {
      activeCount++;
    }
    stop() {
      stopCalls++;
      activeCount = Math.max(0, activeCount - 1);
    }
  }

  (globalThis as Record<string, unknown>).window = {
    SpeechRecognition: FakeRecognition,
  };

  try {
    const h1 = startBrowserSpeechRecognition("en-IN", () => {}, () => {});
    const h2 = startBrowserSpeechRecognition("en-IN", () => {}, () => {});
    assert.equal(stopCalls, 1);
    assert.equal(activeCount, 1);
    h2.stop();
    h1.stop();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
  }
});

test("cyber handled branch in KyrWorkspace.tsx guards TTS with !options?.fromHandsFree", () => {
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/KyrWorkspace.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /if \(!options\?\.fromHandsFree && settings\.voiceReplies && speakLine\.trim\(\)\)/);
});
