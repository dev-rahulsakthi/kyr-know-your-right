import test from "node:test";
import assert from "node:assert/strict";
import { resolveVertexLiveSilenceMs } from "../server/vertex-live-settings.mjs";
import {
  DEFAULT_VERTEX_LIVE_LOCATION,
  DEFAULT_VERTEX_LIVE_MODEL,
  DEFAULT_VERTEX_LIVE_WS_PORT,
  VERTEX_LIVE_WS_PATH,
  buildVertexLiveSystemInstruction,
  downsampleFloat32,
  float32ToPcm16Base64,
  getVertexLiveConfig,
  parseVertexLiveClientMessage,
  pcm16Base64ToFloat32,
  pickVertexLiveVoice,
} from "../src/lib/vertex-live";

test("relay keeps its 1400 ms default and clamps a 2400 ms override to the Vertex limit", () => {
  assert.equal(resolveVertexLiveSilenceMs(), 1400);
  assert.equal(resolveVertexLiveSilenceMs(" 1500 "), 1500);
  assert.equal(resolveVertexLiveSilenceMs("2000"), 2000);
  assert.equal(resolveVertexLiveSilenceMs("2400"), 2000);
  assert.equal(resolveVertexLiveSilenceMs("0"), 0);
  for (const invalid of ["-1", "1400.5", "two seconds"]) {
    assert.equal(resolveVertexLiveSilenceMs(invalid), 1400);
  }
});

test("getVertexLiveConfig returns unconfigured defaults when GOOGLE_CLOUD_PROJECT is unset", () => {
  const cfg = getVertexLiveConfig({});
  assert.equal(cfg.configured, false);
  assert.equal(cfg.project, "");
  assert.equal(cfg.location, DEFAULT_VERTEX_LIVE_LOCATION);
  assert.equal(cfg.model, DEFAULT_VERTEX_LIVE_MODEL);
  assert.equal(cfg.wsPort, DEFAULT_VERTEX_LIVE_WS_PORT);
  assert.equal(cfg.wsPath, VERTEX_LIVE_WS_PATH);
  assert.equal(cfg.publicWsUrl, null);
});

test("getVertexLiveConfig reads configured project, region, model, port, and public URL", () => {
  const cfg = getVertexLiveConfig({
    GOOGLE_CLOUD_PROJECT: "  my-gcp-project ",
    GOOGLE_CLOUD_LOCATION: "asia-south1",
    VERTEX_LIVE_MODEL: "gemini-live-2.5-flash-preview-native-audio-09-2025",
    VERTEX_LIVE_WS_PORT: "4100",
    NEXT_PUBLIC_VERTEX_LIVE_WS_URL: "wss://live.example.com/ws/vertex-live",
  });
  assert.equal(cfg.configured, true);
  assert.equal(cfg.project, "my-gcp-project");
  assert.equal(cfg.location, "asia-south1");
  assert.equal(
    cfg.model,
    "gemini-live-2.5-flash-preview-native-audio-09-2025"
  );
  assert.equal(cfg.wsPort, 4100);
  assert.equal(cfg.publicWsUrl, "wss://live.example.com/ws/vertex-live");
});

test("pickVertexLiveVoice maps female and male genders to Aoede and Puck", () => {
  assert.equal(pickVertexLiveVoice("female"), "Aoede");
  assert.equal(pickVertexLiveVoice("male"), "Puck");
});

test("buildVertexLiveSystemInstruction includes requested language, NALSA 15100, and non-advice guardrails", () => {
  const prompt = buildVertexLiveSystemInstruction("hi-IN", "labour");
  assert.ok(prompt.includes("hi-IN"));
  assert.ok(prompt.includes("Hindi"));
  assert.ok(prompt.includes("15100"));
  assert.ok(prompt.includes("112"));
  assert.ok(prompt.includes("do NOT give legal advice"));
  assert.ok(prompt.includes("labour"));
});

test("parseVertexLiveClientMessage handles valid messages and rejects malformed payloads", () => {
  assert.deepEqual(
    parseVertexLiveClientMessage(
      JSON.stringify({
        type: "start",
        languageCode: "ta-IN",
        voiceGender: "male",
        topic: "consumer",
      })
    ),
    {
      type: "start",
      languageCode: "ta-IN",
      voiceGender: "male",
      topic: "consumer",
    }
  );

  assert.deepEqual(
    parseVertexLiveClientMessage(
      JSON.stringify({
        type: "audio",
        data: "AAAA",
        mimeType: "audio/pcm;rate=16000",
      })
    ),
    {
      type: "audio",
      data: "AAAA",
      mimeType: "audio/pcm;rate=16000",
    }
  );

  assert.deepEqual(
    parseVertexLiveClientMessage(JSON.stringify({ type: "stop" })),
    { type: "stop" }
  );
  assert.deepEqual(
    parseVertexLiveClientMessage(JSON.stringify({ type: "end_turn" })),
    { type: "end_turn" }
  );

  assert.equal(parseVertexLiveClientMessage("not-json"), null);
  assert.equal(parseVertexLiveClientMessage(JSON.stringify({ type: "audio", data: "" })), null);
  assert.equal(parseVertexLiveClientMessage(JSON.stringify({ type: "unknown" })), null);
});

test("float32ToPcm16Base64 and pcm16Base64ToFloat32 round-trip and clamp out-of-range samples", () => {
  const input = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
  const b64 = float32ToPcm16Base64(input);
  const decoded = pcm16Base64ToFloat32(b64);

  assert.equal(decoded.length, input.length);
  assert.ok(Math.abs(decoded[0] - -1) < 1e-3);
  assert.ok(Math.abs(decoded[1] - -0.5) < 1e-3);
  assert.equal(decoded[2], 0);
  assert.ok(Math.abs(decoded[3] - 0.5) < 1e-3);
  assert.ok(Math.abs(decoded[4] - 1) < 1e-3);
});

test("downsampleFloat32 resamples 48kHz to 16kHz proportionally", () => {
  const input = new Float32Array(480);
  for (let i = 0; i < input.length; i++) {
    input[i] = Math.sin(i / 20);
  }
  const resampled = downsampleFloat32(input, 48000, 16000);
  assert.equal(resampled.length, 160);
  assert.deepEqual(downsampleFloat32(input, 16000, 16000), input);
});
