import assert from "node:assert/strict";
import test from "node:test";
import { generateAnswer } from "../src/lib/llm";
import { GET as healthGet } from "../src/app/api/health/route";
import { NextRequest } from "next/server";

function withNoAiKeys<T>(fn: () => Promise<T>): Promise<T> {
  const prevGroq = process.env.GROQ_API_KEY;
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevAnthropic = process.env.ANTHROPIC_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  return fn().finally(() => {
    if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    if (prevAnthropic !== undefined) process.env.ANTHROPIC_API_KEY = prevAnthropic;
  });
}

test("(a) no AI key + matching wage question returns local law summary + helplines and isFallback: true", async () => {
  await withNoAiKeys(async () => {
    const res = await generateAnswer({
      system: "sys",
      context: "",
      question: "I have not received my wages for 3 months. What are my rights?",
      lang: "en-IN",
    });

    assert.equal(res.provider, "local");
    assert.equal(res.isFallback, true);
    assert.ok(res.usedLocalLaw, "expected usedLocalLaw metadata");
    assert.match(res.text, /Reference summary/i);
    assert.match(res.text, /Wages/i);
    assert.match(res.text, /15100/);
    assert.match(res.text, /112/);
    assert.doesNotMatch(res.text, /\[DEMO MODE\]/i);

    const hiRes = await generateAnswer({
      system: "sys",
      context: "",
      question: "My salary is unpaid for 2 months",
      lang: "hi-IN",
    });
    assert.equal(hiRes.provider, "local");
    assert.equal(hiRes.isFallback, true);
    assert.match(hiRes.text, /केवल अंग्रेज़ी/);
    assert.match(hiRes.text, /15100/);
  });
});

test("(b) no AI key + unmatched question returns unavailable message + helplines without inventing law", async () => {
  await withNoAiKeys(async () => {
    const res = await generateAnswer({
      system: "sys",
      context: "",
      question: "What is the weather forecast in Shimla tomorrow?",
      lang: "en-IN",
    });

    assert.equal(res.provider, "local");
    assert.equal(res.isFallback, true);
    assert.equal(res.usedLocalLaw, null);
    assert.match(res.text, /unavailable right now/i);
    assert.match(res.text, /15100/);
    assert.match(res.text, /112/);
  });
});

test("(c) no AI key + binary attachment returns cannot-read message + helplines", async () => {
  await withNoAiKeys(async () => {
    const res = await generateAnswer({
      system: "sys",
      context: "",
      question: "Please explain this notice",
      lang: "en-IN",
      attachment: {
        name: "summons.pdf",
        mimeType: "application/pdf",
        dataBase64: "JVBERi0xLjQ=",
      },
    });

    assert.equal(res.provider, "local");
    assert.equal(res.isFallback, true);
    assert.equal(res.usedLocalLaw, null);
    assert.match(res.text, /summons\.pdf/);
    assert.match(res.text, /cannot be read right now/i);
    assert.match(res.text, /15100/);
  });

  const prevModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_MODEL = "gemini-2.5-flash";
  try {
    const failedBinaryRes = await generateAnswer({
      system: "sys",
      context: "",
      question: "What is this image?",
      lang: "en-IN",
      attachment: {
        name: "notice.png",
        mimeType: "image/png",
        dataBase64: "iVBORw0KGgo=",
      },
      geminiCallerOverride: async () => {
        const err = new Error("401 Unauthorized");
        (err as { status?: number }).status = 401;
        throw err;
      },
    });
    assert.equal(failedBinaryRes.provider, "local");
    assert.equal(failedBinaryRes.isFallback, true);
    assert.match(failedBinaryRes.text, /notice\.png/);
    assert.match(failedBinaryRes.text, /cannot be read right now/i);
    assert.match(failedBinaryRes.text, /15100/);
  } finally {
    if (prevModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = prevModel;
  }
});

test("(d) outcome-prediction and drafting questions still receive safety refusal in fallback", async () => {
  await withNoAiKeys(async () => {
    const outcomeRes = await generateAnswer({
      system: "sys",
      context: "",
      question: "Will I win my case in court?",
      lang: "en-IN",
    });
    assert.equal(outcomeRes.provider, "local");
    assert.equal(outcomeRes.isFallback, true);
    assert.match(outcomeRes.text, /cannot predict case outcomes/i);
    assert.match(outcomeRes.text, /15100/);

    const draftRes = await generateAnswer({
      system: "sys",
      context: "",
      question: "Please draft a legal notice for me",
      lang: "en-IN",
    });
    assert.equal(draftRes.provider, "local");
    assert.equal(draftRes.isFallback, true);
    assert.match(draftRes.text, /draft or file legal documents/i);
  });
});

test("(e) health route reports aiAvailable false when no AI key is set and true when configured", async () => {
  await withNoAiKeys(async () => {
    const req = new NextRequest("http://localhost:3000/api/health");
    const res1 = await healthGet(req);
    const body1 = (await res1.json()) as {
      aiAvailable: boolean;
      activeLlm: string;
    };
    assert.equal(body1.aiAvailable, false);
    assert.equal(body1.activeLlm, "none");

    process.env.GROQ_API_KEY = "test-key-not-real";
    const res2 = await healthGet(req);
    const body2 = (await res2.json()) as {
      aiAvailable: boolean;
      activeLlm: string;
    };
    assert.equal(body2.aiAvailable, true);
    assert.equal(body2.activeLlm, "groq");
  });
});

test("when every AI provider fails, text questions get the local summary instead of an error", async () => {
  const saved = {
    groq: process.env.GROQ_API_KEY,
    gemini: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    anthropic: process.env.ANTHROPIC_API_KEY,
  };
  delete process.env.GROQ_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-not-real";
  process.env.GEMINI_MODEL = "test-model";
  try {
    const result = await generateAnswer({
      system: "test",
      context: "",
      question: "How do I file an RTI application?",
      lang: "en-IN",
      geminiCallerOverride: async () => {
        const err = new Error("unauthorized") as Error & { status?: number };
        err.status = 401;
        throw err;
      },
    });
    assert.equal(result.provider, "local");
    assert.equal(result.isFallback, true);
    assert.match(result.text, /Right to Information/i);
  } finally {
    for (const [k, v] of [
      ["GROQ_API_KEY", saved.groq],
      ["GEMINI_API_KEY", saved.gemini],
      ["GEMINI_MODEL", saved.model],
      ["ANTHROPIC_API_KEY", saved.anthropic],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("Groq rate limit on the main model moves straight to the second Groq model", async () => {
  const saved = {
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GROQ_FALLBACK_MODEL: process.env.GROQ_FALLBACK_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  };
  const realFetch = globalThis.fetch;
  const calls: Array<{ model: string; reasoning?: string }> = [];
  process.env.GROQ_API_KEY = "mock-groq-val";
  process.env.GROQ_MODEL = "main-model";
  delete process.env.GROQ_FALLBACK_MODEL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  globalThis.fetch = (async (_url: string, init?: { body?: string }) => {
    const body = JSON.parse(init?.body || "{}");
    calls.push({ model: body.model, reasoning: body.reasoning_effort });
    if (body.model === "main-model") {
      return new Response(JSON.stringify({ error: { message: "rate limited" } }), { status: 429 });
    }
    // Shaped like a real Groq chat completion, so the AI SDK accepts it.
    return new Response(
      JSON.stringify({
        id: "chatcmpl-test",
        object: "chat.completion",
        created: 1765500000,
        model: body.model,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "answer from second model" },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  }) as typeof fetch;
  try {
    const started = Date.now();
    const result = await generateAnswer({ system: "s", context: "", question: "q", lang: "en-IN" });
    assert.equal(result.provider, "groq");
    assert.equal(result.text, "answer from second model");
    assert.deepEqual(calls, [
      { model: "main-model", reasoning: undefined },
      { model: "openai/gpt-oss-120b", reasoning: "low" },
    ]);
    assert.ok(Date.now() - started < 500, "no retry wait before switching models");
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("when every Groq model is rate limited, each is tried once before giving up on Groq", async () => {
  const saved = {
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GROQ_FALLBACK_MODEL: process.env.GROQ_FALLBACK_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  };
  const realFetch = globalThis.fetch;
  const models: string[] = [];
  process.env.GROQ_API_KEY = "mock-groq-val";
  process.env.GROQ_MODEL = "main-model";
  delete process.env.GROQ_FALLBACK_MODEL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  globalThis.fetch = (async (_url: string, init?: { body?: string }) => {
    models.push(JSON.parse(init?.body || "{}").model);
    return new Response(JSON.stringify({ error: { message: "rate limited" } }), { status: 429 });
  }) as typeof fetch;
  try {
    const result = await generateAnswer({ system: "s", context: "", question: "what is RTI", lang: "en-IN" });
    assert.equal(result.provider, "local", "falls back to the local summary, never an error");
    assert.deepEqual(models.slice(0, 3), ["main-model", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
