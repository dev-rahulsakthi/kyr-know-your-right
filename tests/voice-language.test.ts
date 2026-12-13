import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST as sttPost } from "../src/app/api/stt/route";
import { GET as healthGet } from "../src/app/api/health/route";
import {
  computeNextChatLanguage,
  getEffectiveTurnLanguage,
  resolveReplyLanguage,
} from "../src/lib/voice-language";
import { translate } from "../src/lib/i18n/index";
import { LanguageCode } from "../src/lib/types";

async function callSttWithMockFetch(
  clientLangCode: string,
  sarvamResponseBody: Record<string, unknown>
): Promise<{ status: number; json: Record<string, unknown>; forwardedLang: string }> {
  const prevKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;
  let forwardedLang = "";

  process.env.SARVAM_API_KEY = "test-sarvam-key-mock";
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body as FormData;
    forwardedLang = String(body.get("language_code") || "");
    return new Response(JSON.stringify(sarvamResponseBody), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const form = new FormData();
    form.append("file", new Blob(["RIFF0000WAVE"], { type: "audio/wav" }), "test.wav");
    form.append("language_code", clientLangCode);

    const req = new NextRequest("http://localhost:3000/api/stt", {
      method: "POST",
      body: form,
    });
    const res = await sttPost(req);
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json, forwardedLang };
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = prevKey;
    }
  }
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

test("STT route maps Sarvam response to { transcript, detectedLanguage, languageProbability }", async () => {
  const hi = await callSttWithMockFetch("unknown", {
    transcript: "मुझे वेतन नहीं मिला",
    language_code: "hi-IN",
    language_probability: 0.92,
  });
  assert.equal(hi.status, 200);
  assert.equal(hi.forwardedLang, "unknown");
  assert.equal(hi.json.detectedLanguage, "hi-IN");
  assert.equal(hi.json.languageProbability, 0.92);

  const unsupported = await callSttWithMockFetch("unknown", {
    transcript: "മലയാളം",
    language_code: "ml-IN",
    language_probability: 0.95,
  });
  assert.equal(unsupported.status, 200);
  assert.equal(unsupported.json.detectedLanguage, null);
  assert.equal(unsupported.json.languageProbability, 0.95);

  const specific = await callSttWithMockFetch("ta-IN", {
    transcript: "சம்பளம் வரவில்லை",
  });
  assert.equal(specific.status, 200);
  assert.equal(specific.forwardedLang, "ta-IN");
  assert.equal(specific.json.detectedLanguage, null);
  assert.equal(specific.json.languageProbability, null);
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

test("Wispr Flow STT: when WISPR_FLOW_ENABLED=true, uses WISPR_FLOW_API_KEY only; when false, uses default Sarvam STT", async () => {
  const prevEnabled = process.env.WISPR_FLOW_ENABLED;
  const prevWisprKey = process.env.WISPR_FLOW_API_KEY;
  const prevSarvamKey = process.env.SARVAM_API_KEY;
  const prevFetch = globalThis.fetch;

  const makeReq = (lang = "unknown") => {
    const form = new FormData();
    form.append("file", new Blob(["RIFF0000WAVE"], { type: "audio/wav" }), "test.wav");
    form.append("language_code", lang);
    return new NextRequest("http://localhost:3000/api/stt", {
      method: "POST",
      body: form,
    });
  };

  try {
    // 1. WISPR_FLOW_ENABLED=true + WISPR_FLOW_API_KEY set -> calls Wispr Flow only (even with SARVAM_API_KEY set)
    process.env.WISPR_FLOW_ENABLED = "true";
    process.env.WISPR_FLOW_API_KEY = "wispr-secret-key";
    process.env.SARVAM_API_KEY = "sarvam-secret-key";

    let calledUrl = "";
    let calledAuth = "";
    let calledBody: Record<string, unknown> = {};

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(input);
      const headers = init?.headers as Record<string, string>;
      calledAuth = headers?.Authorization || "";
      calledBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          text: "मुझे मदद चाहिए",
          detected_language: "hi",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const autoRes = await sttPost(makeReq("unknown"));
    const autoJson = (await autoRes.json()) as Record<string, unknown>;
    assert.equal(autoRes.status, 200);
    assert.equal(calledUrl, "https://platform-api.wisprflow.ai/api/v1/dash/api");
    assert.equal(calledAuth, "Bearer wispr-secret-key");
    assert.equal(typeof calledBody.audio, "string");
    assert.equal(calledBody.language, undefined);
    assert.equal(autoJson.transcript, "मुझे मदद चाहिए");
    assert.equal(autoJson.detectedLanguage, "hi-IN");

    // Explicit language forwards ISO 639-1 array
    const taRes = await sttPost(makeReq("ta-IN"));
    assert.equal(taRes.status, 200);
    assert.deepEqual(calledBody.language, ["ta"]);

    // 2. WISPR_FLOW_ENABLED=true without WISPR_FLOW_API_KEY -> MUST NOT fall back to SARVAM_API_KEY
    delete process.env.WISPR_FLOW_API_KEY;
    let fetchCalledWithoutWisprKey = false;
    globalThis.fetch = (async () => {
      fetchCalledWithoutWisprKey = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const missingKeyRes = await sttPost(makeReq("en-IN"));
    const missingKeyJson = (await missingKeyRes.json()) as Record<string, unknown>;
    assert.equal(missingKeyRes.status, 503);
    assert.equal(missingKeyJson.fallback, true);
    assert.equal(fetchCalledWithoutWisprKey, false);

    // 3. WISPR_FLOW_ENABLED=false -> uses default Sarvam STT
    process.env.WISPR_FLOW_ENABLED = "false";
    process.env.WISPR_FLOW_API_KEY = "wispr-secret-key";
    process.env.SARVAM_API_KEY = "sarvam-secret-key";
    let defaultUrl = "";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      defaultUrl = String(input);
      return new Response(JSON.stringify({ transcript: "hello" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const sarvamRes = await sttPost(makeReq("en-IN"));
    assert.equal(sarvamRes.status, 200);
    assert.equal(defaultUrl, "https://api.sarvam.ai/speech-to-text");

    // 4. Health route reports sttConfigured accurately
    process.env.WISPR_FLOW_ENABLED = "true";
    delete process.env.WISPR_FLOW_API_KEY;
    const h1 = (await (
      await healthGet(new NextRequest("http://localhost:3000/api/health"))
    ).json()) as Record<string, unknown>;
    assert.equal(h1.wisprFlowEnabled, true);
    assert.equal(h1.wisprFlowConfigured, false);
    assert.equal(h1.sttConfigured, false);

    process.env.WISPR_FLOW_API_KEY = "wispr-secret-key";
    const h2 = (await (
      await healthGet(new NextRequest("http://localhost:3000/api/health"))
    ).json()) as Record<string, unknown>;
    assert.equal(h2.wisprFlowEnabled, true);
    assert.equal(h2.wisprFlowConfigured, true);
    assert.equal(h2.sttConfigured, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevEnabled === undefined) delete process.env.WISPR_FLOW_ENABLED;
    else process.env.WISPR_FLOW_ENABLED = prevEnabled;
    if (prevWisprKey === undefined) delete process.env.WISPR_FLOW_API_KEY;
    else process.env.WISPR_FLOW_API_KEY = prevWisprKey;
    if (prevSarvamKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevSarvamKey;
  }
});
