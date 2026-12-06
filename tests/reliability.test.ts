import test from "node:test";
import assert from "node:assert/strict";
import {
  HttpClientError,
  classifyHttpStatus,
  outboundFetch,
} from "../src/lib/http";
import {
  clearDeepHealthCacheForTests,
  getDeepHealthStatus,
} from "../src/lib/health-deep";

test("outboundFetch: retries once on 5xx and network error, never on 4xx, never when disabled", async () => {
  // 1. 5xx retries once and succeeds
  let attempts5xx = 0;
  const res5xx = await outboundFetch("https://example.test/api", {
    backoffMs: 1,
    fetcher: async () => {
      attempts5xx++;
      if (attempts5xx === 1) {
        return new Response("err", { status: 502 });
      }
      return new Response("ok", { status: 200 });
    },
  });
  assert.equal(attempts5xx, 2);
  assert.equal(res5xx.status, 200);

  // 2. 4xx never retries
  let attempts4xx = 0;
  const res4xx = await outboundFetch("https://example.test/api", {
    backoffMs: 1,
    fetcher: async () => {
      attempts4xx++;
      return new Response("bad", { status: 400 });
    },
  });
  assert.equal(attempts4xx, 1);
  assert.equal(res4xx.status, 400);

  // 3. retryOnServerOrNetwork=false never retries 5xx (billable guard)
  let attemptsNoRetry = 0;
  const resNoRetry = await outboundFetch("https://example.test/billable", {
    retryOnServerOrNetwork: false,
    backoffMs: 1,
    fetcher: async () => {
      attemptsNoRetry++;
      return new Response("err", { status: 503 });
    },
  });
  assert.equal(attemptsNoRetry, 1);
  assert.equal(resNoRetry.status, 503);

  // 4. Network error retries once, throws HttpClientError without leaking body/headers
  let attemptsNet = 0;
  await assert.rejects(
    () =>
      outboundFetch("https://example.test/net", {
        method: "POST",
        headers: { Authorization: "Bearer secret-token-xyz" },
        body: JSON.stringify({ secretUserText: "my private question" }),
        backoffMs: 1,
        fetcher: async () => {
          attemptsNet++;
          throw new Error("ECONNRESET");
        },
      }),
    (err: unknown) => {
      assert.ok(err instanceof HttpClientError);
      assert.equal(err.kind, "upstream_down");
      assert.ok(!err.message.includes("secret-token-xyz"));
      assert.ok(!err.message.includes("my private question"));
      return true;
    }
  );
  assert.equal(attemptsNet, 2);

  // 5. Timeout throws HttpClientError(kind="timeout", status=504)
  await assert.rejects(
    () =>
      outboundFetch("https://example.test/slow", {
        timeoutMs: 15,
        retryOnServerOrNetwork: false,
        fetcher: async (_url, init) =>
          await new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      }),
    (err: unknown) => {
      assert.ok(err instanceof HttpClientError);
      assert.equal(err.kind, "timeout");
      assert.equal(err.status, 504);
      return true;
    }
  );

  assert.equal(classifyHttpStatus(429), "rate_limited");
  assert.equal(classifyHttpStatus(401), "auth");
  assert.equal(classifyHttpStatus(504), "timeout");
});

test("getDeepHealthStatus: probes configured services via non-billable URLs and caches 60s", async () => {
  clearDeepHealthCacheForTests();
  const prevGroq = process.env.GROQ_API_KEY;
  const prevEcourts = process.env.ECOURTS_API_KEY;
  process.env.GROQ_API_KEY = "mock-groq-val";
  process.env.ECOURTS_API_KEY = "mock-ecourts-val";

  const probedUrls: string[] = [];
  const mockFetcher = (async (url: RequestInfo | URL) => {
    probedUrls.push(String(url));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    const first = await getDeepHealthStatus({ fetcher: mockFetcher });
    assert.equal(first.services.groq.configured, true);
    assert.equal(first.services.groq.reachable, "yes");
    assert.equal(first.services.ecourts.configured, true);
    assert.equal(first.services.ecourts.reachable, "yes");
    assert.equal(first.services.anthropic.reachable, "not checked");

    // Must never call billable eCourts search or case-detail
    for (const u of probedUrls) {
      assert.equal(/\/v2\/search|\/api\/partner\/case\//.test(u), false);
    }
    // Must never expose key values
    assert.equal(JSON.stringify(first).includes("mock-groq-val"), false);
    assert.equal(JSON.stringify(first).includes("mock-ecourts-val"), false);

    // 2nd call within 60s uses cache
    const countBefore = probedUrls.length;
    const second = await getDeepHealthStatus({ fetcher: mockFetcher });
    assert.equal(probedUrls.length, countBefore);
    assert.equal(second.checkedAt, first.checkedAt);
  } finally {
    clearDeepHealthCacheForTests();
    if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroq;
    if (prevEcourts === undefined) delete process.env.ECOURTS_API_KEY;
    else process.env.ECOURTS_API_KEY = prevEcourts;
  }
});
