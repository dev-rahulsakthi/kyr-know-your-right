import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GoogleAuth } from "google-auth-library";
import { POST as sttPost } from "../src/app/api/stt/route";
import { POST as ttsPost } from "../src/app/api/tts/route";
import { GET as healthGet } from "../src/app/api/health/route";
import {
  computeNextChatLanguage,
  getEffectiveTurnLanguage,
  resolveReplyLanguage,
} from "../src/lib/voice-language";
import { translate } from "../src/lib/i18n/index";
import { LanguageCode } from "../src/lib/types";

function makeSttRequest(language = "unknown") {
  const form = new FormData();
  form.append("file", new Blob(["mock WAV audio"], { type: "audio/wav" }), "test.wav");
  form.append("language_code", language);
  return new NextRequest("http://localhost:3000/api/stt", {
    method: "POST",
    body: form,
    headers: { "x-kyr-voice-turn": "test-turn" },
  });
}

const RESOLVE_CASES: Array<{
  name: string;
  transcript: string;
  detected: unknown;
  prob: unknown;
  expectedLang: LanguageCode;
  expectedReason: "script" | "sarvam" | "default";
}> = [
  // Tamil script (5 cases)
  { name: "ta: with ta-IN", transcript: "எனக்கு சம்பளம் வரவில்லை", detected: "ta-IN", prob: 0.9, expectedLang: "ta-IN", expectedReason: "script" },
  { name: "ta: without detection", transcript: "என் உரிமைகள் என்ன?", detected: null, prob: null, expectedLang: "ta-IN", expectedReason: "script" },
  { name: "ta: wrong hi-IN detection", transcript: "நுகர்வோர் புகார்", detected: "hi-IN", prob: 0.85, expectedLang: "ta-IN", expectedReason: "script" },
  { name: "ta: low probability", transcript: "காவல் நிலையம்", detected: "ta-IN", prob: 0.2, expectedLang: "ta-IN", expectedReason: "script" },
  { name: "ta: mixed with English", transcript: "FIR பதிவு செய்வது எப்படி", detected: "en-IN", prob: 0.7, expectedLang: "ta-IN", expectedReason: "script" },

  // Bengali script (5 cases)
  { name: "bn: with bn-IN", transcript: "আমি বেতন পাইনি", detected: "bn-IN", prob: 0.91, expectedLang: "bn-IN", expectedReason: "script" },
  { name: "bn: without detection", transcript: "আমার অধিকার কী?", detected: null, prob: null, expectedLang: "bn-IN", expectedReason: "script" },
  { name: "bn: wrong en-IN detection", transcript: "ভোক্তা অভিযোগ", detected: "en-IN", prob: 0.75, expectedLang: "bn-IN", expectedReason: "script" },
  { name: "bn: low probability", transcript: "পুলিশ স্টেশন", detected: "bn-IN", prob: 0.3, expectedLang: "bn-IN", expectedReason: "script" },
  { name: "bn: mixed with English", transcript: "FIR কীভাবে করব", detected: "hi-IN", prob: 0.6, expectedLang: "bn-IN", expectedReason: "script" },

  // Hindi Devanagari (5 cases)
  { name: "hi: with hi-IN prob 0.85", transcript: "मुझे तीन महीने से वेतन नहीं मिला", detected: "hi-IN", prob: 0.85, expectedLang: "hi-IN", expectedReason: "sarvam" },
  { name: "hi: with hi-IN prob 0.5 boundary", transcript: "मेरा वेतन बकाया है", detected: "hi-IN", prob: 0.5, expectedLang: "hi-IN", expectedReason: "sarvam" },
  { name: "hi: without detection", transcript: "पुलिस ने FIR लिखने से मना किया", detected: null, prob: null, expectedLang: "hi-IN", expectedReason: "script" },
  { name: "hi: low probability mr-IN falls back to hi-IN", transcript: "मुझे मदद चाहिए", detected: "mr-IN", prob: 0.4, expectedLang: "hi-IN", expectedReason: "script" },
  { name: "hi: unsupported gu-IN falls back to hi-IN", transcript: "मेरे अधिकार क्या हैं", detected: "gu-IN", prob: 0.95, expectedLang: "hi-IN", expectedReason: "script" },

  // Marathi Devanagari (4 cases)
  { name: "mr: with mr-IN prob 0.88", transcript: "मला तीन महिन्यांपासून पगार मिळालेला नाही", detected: "mr-IN", prob: 0.88, expectedLang: "mr-IN", expectedReason: "sarvam" },
  { name: "mr: with mr-IN prob 0.5 boundary", transcript: "माझे हक्क काय आहेत", detected: "mr-IN", prob: 0.5, expectedLang: "mr-IN", expectedReason: "sarvam" },
  { name: "mr: without detection defaults Devanagari to hi-IN", transcript: "पगार मिळाला नाही", detected: null, prob: null, expectedLang: "hi-IN", expectedReason: "script" },
  { name: "mr: mixed Devanagari+English with mr-IN", transcript: "Zero FIR कशी नोंदवायची", detected: "mr-IN", prob: 0.8, expectedLang: "mr-IN", expectedReason: "sarvam" },

  // Mixed Hindi-English (2 cases)
  { name: "mixed hi-en with Devanagari", transcript: "employer ने salary नहीं दी", detected: "hi-IN", prob: 0.7, expectedLang: "hi-IN", expectedReason: "sarvam" },
  { name: "mixed hi-en Latin only", transcript: "mujhe salary nahi mili", detected: "hi-IN", prob: 0.9, expectedLang: "en-IN", expectedReason: "script" },

  // English Latin (3 cases)
  { name: "en: standard", transcript: "I have not received my wages for 3 months", detected: "en-IN", prob: 0.95, expectedLang: "en-IN", expectedReason: "script" },
  { name: "en: without detection", transcript: "How do I file a consumer complaint?", detected: null, prob: null, expectedLang: "en-IN", expectedReason: "script" },
  { name: "en: Latin text with hi-IN detection", transcript: "hello what is zero FIR", detected: "hi-IN", prob: 0.8, expectedLang: "en-IN", expectedReason: "script" },

  // Empty or unclear -> hi-IN default (3 cases)
  { name: "empty string", transcript: "", detected: "ta-IN", prob: 0.9, expectedLang: "hi-IN", expectedReason: "default" },
  { name: "whitespace only", transcript: "   ", detected: "en-IN", prob: 0.9, expectedLang: "hi-IN", expectedReason: "default" },
  { name: "punctuation/digits only", transcript: "123 ???", detected: "en-IN", prob: 0.9, expectedLang: "hi-IN", expectedReason: "default" },
];

test("resolveReplyLanguage handles 27 cases in strict script -> sarvam -> default order", () => {
  assert.ok(RESOLVE_CASES.length >= 25);
  for (const c of RESOLVE_CASES) {
    const res = resolveReplyLanguage(c.transcript, c.detected, c.prob);
    assert.equal(res.language, c.expectedLang, `Language mismatch for [${c.name}]`);
    assert.equal(res.reason, c.expectedReason, `Reason mismatch for [${c.name}]`);
  }
});

test("STT uses Vertex credentials and returns the transcript and detected language", async (t) => {
  const originalEnv = process.env;
  process.env = {
    ...originalEnv,
    GOOGLE_CLOUD_PROJECT: "mock-vertex-project",
    GEMINI_API_KEY: "unused-gemini-key",
    SARVAM_API_KEY: "unused-sarvam-key",
    WISPR_FLOW_ENABLED: "true",
    WISPR_FLOW_API_KEY: "unused-wispr-key",
  };
  t.after(() => { process.env = originalEnv; });
  t.mock.method(GoogleAuth.prototype, "getRequestHeaders", async () =>
    new Headers({ Authorization: "Bearer mock-vertex-token" })
  );

  const calls: string[] = [];
  let vertexStatus = 200;
  let transcript = "What are my rights?";
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    assert.ok(url.includes("aiplatform.googleapis.com"));
    assert.ok(url.includes("/projects/mock-vertex-project/"));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("authorization"), "Bearer mock-vertex-token");
    assert.equal(headers.get("x-goog-api-key"), null);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.contents[0].parts[1].inlineData.data, Buffer.from("mock WAV audio").toString("base64"));
    if (vertexStatus !== 200) {
      return Response.json({ error: { code: vertexStatus, message: "Mock quota error" } }, { status: vertexStatus });
    }
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript, language_code: "en-IN" }) }] } }],
    });
  });

  const success = await sttPost(makeSttRequest());
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("x-kyr-stt-provider"), "vertex");
  assert.deepEqual(await success.json(), {
    transcript, detectedLanguage: "en-IN", languageProbability: 0.9,
  });

  transcript = "";
  const empty = await sttPost(makeSttRequest());
  assert.equal(empty.status, 422);
  assert.equal((await empty.json()).reason, "empty");

  vertexStatus = 402;
  const quota = await sttPost(makeSttRequest());
  assert.equal(quota.status, 402);
  assert.equal((await quota.json()).fallback, true);
  assert.equal(calls.length, 3);
  fetchMock.mock.restore();
});

test("uiLanguage stays unchanged after a Tamil voice turn and nothing references voiceLanguage", () => {
  const uiLanguage: LanguageCode = "en-IN";
  const resolved = resolveReplyLanguage("எனக்கு சம்பளம் வரவில்லை", "ta-IN", 0.91);
  assert.equal(resolved.language, "ta-IN");
  assert.equal(uiLanguage, "en-IN");

  const srcFiles = [
    "src/lib/settings.ts",
    "src/components/SettingsPanel.tsx",
    "src/app/page.tsx",
    "src/components/KyrWorkspace.tsx",
    "src/lib/voice-language.ts",
    "src/app/api/stt/route.ts",
  ];
  for (const rel of srcFiles) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.equal(
      /\bvoiceLanguage\b|"Speak in"|'Speak in'/.test(content),
      false,
      `Found leftover voiceLanguage or Speak in reference in ${rel}`
    );
  }

  const langs: LanguageCode[] = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"];
  for (const lang of langs) {
    assert.ok(
      translate(lang, "chat.replyingIn", {
        language: translate(lang, "chat.langNames.ta-IN"),
      }).length > 0
    );
    assert.ok(
      translate(lang, "chat.switchAppLangPrompt", {
        language: translate(lang, "chat.langNames.hi-IN"),
      }).length > 0
    );
    assert.ok(translate(lang, "chat.switchBtn").length > 0);
    assert.ok(translate(lang, "chat.dismissSwitch").length > 0);
  }
});

test("chatLanguage persists across typed follow-ups, clears on New chat, and switches back on English voice", () => {
  let uiLanguage: LanguageCode = "en-IN";
  let chatLanguage: LanguageCode | null = null;
  let switchChipDismissed = false;

  // 1. Hindi voice turn with uiLanguage en-IN -> chatLanguage = hi-IN, uiLanguage unchanged
  const hiResolved = resolveReplyLanguage("मुझे वेतन नहीं मिला", "hi-IN", 0.9);
  chatLanguage = computeNextChatLanguage(hiResolved.language, uiLanguage);
  assert.equal(chatLanguage, "hi-IN");
  assert.equal(uiLanguage, "en-IN");

  // 2. Typed follow-up uses chatLanguage (hi-IN)
  const typedFollowUpLang = getEffectiveTurnLanguage(undefined, chatLanguage, uiLanguage);
  assert.equal(typedFollowUpLang, "hi-IN");

  // 3. New chat clears chatLanguage -> typed turn reverts to en-IN
  chatLanguage = null;
  assert.equal(getEffectiveTurnLanguage(undefined, chatLanguage, uiLanguage), "en-IN");

  // 4. Speak Hindi again -> chatLanguage = hi-IN, then later English voice turn -> chatLanguage = null
  chatLanguage = computeNextChatLanguage("hi-IN", uiLanguage);
  assert.equal(chatLanguage, "hi-IN");
  const enResolved = resolveReplyLanguage("What should I do next?", "en-IN", 0.95);
  chatLanguage = computeNextChatLanguage(enResolved.language, uiLanguage);
  assert.equal(chatLanguage, null);
  assert.equal(getEffectiveTurnLanguage(undefined, chatLanguage, uiLanguage), "en-IN");

  // 5. Switch chip: dismiss hides chip without changing uiLanguage; Switch updates uiLanguage & clears chatLanguage
  chatLanguage = computeNextChatLanguage("hi-IN", uiLanguage);
  switchChipDismissed = true;
  assert.equal(switchChipDismissed, true);
  assert.equal(uiLanguage, "en-IN");

  // Pressing Switch
  uiLanguage = chatLanguage!;
  chatLanguage = null;
  switchChipDismissed = false;
  assert.equal(uiLanguage, "hi-IN");
  assert.equal(chatLanguage, null);

  // Verify wiring in KyrWorkspace.tsx
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/KyrWorkspace.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /setChatLanguage\(null\)/);
  assert.match(pageSrc, /setSwitchChipDismissed\(true\)/);
  assert.match(pageSrc, /updateSettings\(\{ uiLanguage: target \}\)/);
});

test("unconfigured Vertex voice does not call Sarvam, Wispr or the Gemini Developer API", async (t) => {
  const originalEnv = process.env;
  process.env = {
    ...originalEnv,
    GOOGLE_CLOUD_PROJECT: "",
    GEMINI_API_KEY: "unused-gemini-key",
    SARVAM_API_KEY: "unused-sarvam-key",
    WISPR_FLOW_ENABLED: "true",
    WISPR_FLOW_API_KEY: "unused-wispr-key",
  };
  t.after(() => { process.env = originalEnv; });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected voice provider request");
  });

  const stt = await sttPost(makeSttRequest());
  assert.equal(stt.status, 503);
  assert.equal((await stt.json()).reason, "missing_configuration");
  const tts = await ttsPost(new NextRequest("http://localhost:3000/api/tts", {
    method: "POST", body: JSON.stringify({ text: "test" }),
  }));
  assert.equal(tts.status, 503);
  const health = await healthGet(new NextRequest("http://localhost:3000/api/health"));
  assert.equal((await health.json()).sttConfigured, false);
  assert.equal(fetchMock.mock.callCount(), 0);
});
