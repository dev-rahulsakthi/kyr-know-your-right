import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import {
  flushCountersNow,
  getStatsSnapshot,
  isCountersEnabled,
  recordCounterEvent,
  resetCountersForTest,
  verifyStatsBearerToken,
} from "../src/lib/counters";
import { GET as statsGet } from "../src/app/api/stats/route";

test("counters are disabled by default and record nothing unless KYR_COUNTERS=on", () => {
  const prev = process.env.KYR_COUNTERS;
  const prevDir = process.env.KYR_COUNTERS_DIR;
  // Isolate from any real counts a local server has written to data/counters.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyr-counters-off-"));
  delete process.env.KYR_COUNTERS;
  process.env.KYR_COUNTERS_DIR = tmpDir;
  resetCountersForTest();

  try {
    assert.equal(isCountersEnabled(), false);
    recordCounterEvent("chat_turn");
    const snap = getStatsSnapshot();
    assert.equal(snap.enabled, false);
    assert.deepEqual(snap.days, {});
    assert.equal(fs.existsSync(path.join(tmpDir, "counters.json")), false);
  } finally {
    if (prev !== undefined) process.env.KYR_COUNTERS = prev;
    if (prevDir === undefined) delete process.env.KYR_COUNTERS_DIR;
    else process.env.KYR_COUNTERS_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    resetCountersForTest();
  }
});

test("counters record allowed events, flush to KYR_COUNTERS_DIR, and suppress <5 when day total <20", () => {
  const prevEnabled = process.env.KYR_COUNTERS;
  const prevDir = process.env.KYR_COUNTERS_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyr-counters-"));

  process.env.KYR_COUNTERS = "on";
  process.env.KYR_COUNTERS_DIR = tmpDir;
  resetCountersForTest();

  try {
    const fixedDay = new Date("2026-12-06T12:00:00Z");
    for (let i = 0; i < 6; i++) recordCounterEvent("chat_turn", fixedDay);
    for (let i = 0; i < 3; i++) recordCounterEvent("tts_request", fixedDay);

    assert.equal(flushCountersNow(), true);
    assert.ok(fs.existsSync(path.join(tmpDir, "counters.json")));

    const snapLow = getStatsSnapshot();
    assert.equal(snapLow.enabled, true);
    assert.equal(snapLow.days["2026-12-06"]?.total, 9);
    assert.equal(snapLow.days["2026-12-06"]?.buckets.chat_turn, 6);
    assert.equal(snapLow.days["2026-12-06"]?.buckets.tts_request, "<5");

    for (let i = 0; i < 12; i++) recordCounterEvent("chat_turn", fixedDay);
    const snapHigh = getStatsSnapshot();
    assert.equal(snapHigh.days["2026-12-06"]?.total, 21);
    assert.equal(snapHigh.days["2026-12-06"]?.buckets.tts_request, 3);
  } finally {
    if (prevEnabled === undefined) delete process.env.KYR_COUNTERS;
    else process.env.KYR_COUNTERS = prevEnabled;
    if (prevDir === undefined) delete process.env.KYR_COUNTERS_DIR;
    else process.env.KYR_COUNTERS_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    resetCountersForTest();
  }
});

test("GET /api/stats enforces constant-time bearer auth and returns 404 when token unset", async () => {
  const prevToken = process.env.KYR_STATS_TOKEN;
  delete process.env.KYR_STATS_TOKEN;

  try {
    assert.equal(verifyStatsBearerToken("Bearer anything"), "missing_config");
    const r404 = await statsGet(new NextRequest("http://localhost/api/stats"));
    assert.equal(r404.status, 404);

    process.env.KYR_STATS_TOKEN = "test-pilot-token-123";
    const r401Missing = await statsGet(
      new NextRequest("http://localhost/api/stats")
    );
    assert.equal(r401Missing.status, 401);

    const r401Wrong = await statsGet(
      new NextRequest("http://localhost/api/stats", {
        headers: { authorization: "Bearer wrong-token" },
      })
    );
    assert.equal(r401Wrong.status, 401);

    const r200 = await statsGet(
      new NextRequest("http://localhost/api/stats", {
        headers: { authorization: "Bearer test-pilot-token-123" },
      })
    );
    assert.equal(r200.status, 200);
    const body = (await r200.json()) as { enabled: boolean; days: Record<string, unknown> };
    assert.equal(typeof body.enabled, "boolean");
    assert.equal(typeof body.days, "object");
  } finally {
    if (prevToken === undefined) delete process.env.KYR_STATS_TOKEN;
    else process.env.KYR_STATS_TOKEN = prevToken;
  }
});
