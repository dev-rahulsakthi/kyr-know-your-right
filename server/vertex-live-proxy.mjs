import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
} from "@google/genai";
import { WebSocketServer } from "ws";
import { resolveVertexLiveSilenceMs } from "./vertex-live-settings.mjs";

const DEFAULT_LOCATION = "us-central1";
const DEFAULT_MODEL = "gemini-live-2.5-flash-native-audio";
const DEFAULT_WS_PORT = 3001;
const WS_PATH = "/ws/vertex-live";

const LANGUAGE_NAMES = {
  "en-IN": "English (India)",
  "hi-IN": "Hindi",
  "mr-IN": "Marathi",
  "ta-IN": "Tamil",
  "bn-IN": "Bengali",
};

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!key || process.env[key] !== undefined) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch {
    // Ignore unreadable env files
  }
}

function loadProjectEnv() {
  const cwd = process.cwd();
  loadEnvFile(path.join(cwd, ".env.local"));
  loadEnvFile(path.join(cwd, ".env"));
}

function pickVoiceName(gender) {
  return gender === "male" ? "Puck" : "Aoede";
}

function buildSystemInstruction(lang, topic) {
  const languageLabel = LANGUAGE_NAMES[lang] || lang || "English (India)";
  const topicNote =
    typeof topic === "string" && topic.trim() && topic.trim() !== "general"
      ? ` Current user topic focus: ${topic.trim()}.`
      : "";

  return [
    "You are KYR (Know Your Right), a calm, helpful legal INFORMATION voice assistant for India.",
    `Reply in ${languageLabel} (language code: ${lang || "en-IN"}) using very simple, clear language and short spoken sentences.`,
    "Provide general legal information only: do NOT give legal advice, do NOT predict case outcomes, and do NOT draft or file legal documents.",
    "If you are unsure or need specific case details, say so clearly and suggest calling NALSA free legal aid helpline 15100 or consulting a qualified lawyer.",
    "If the user mentions immediate danger, violence, or an emergency, immediately tell them to call Emergency 112, Women Helpline 181, Childline 1098, or NALSA 15100.",
    `Do not ask for personal data beyond what is needed.${topicNote}`,
  ].join(" ");
}

function safeSendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

loadProjectEnv();
// Ensure @google/genai strictly uses Vertex AI + ADC without API-key conflict logs
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;

const project = process.env.GOOGLE_CLOUD_PROJECT?.trim() || "";
const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_LOCATION;
const model = process.env.VERTEX_LIVE_MODEL?.trim() || DEFAULT_MODEL;
const silenceDurationMs = resolveVertexLiveSilenceMs(process.env.VERTEX_LIVE_SILENCE_MS);
const parsedPort = Number(process.env.PORT?.trim() || process.env.VERTEX_LIVE_WS_PORT?.trim());
const port =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : DEFAULT_WS_PORT;

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        configured: Boolean(project),
        location,
        model,
        silenceDurationMs,
        wsPath: WS_PATH,
      })
    );
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

const wss = new WebSocketServer({ server, path: WS_PATH });

wss.on("connection", (ws) => {
  let vertexSession = null;
  let closed = false;
  let connecting = false;

  const closeAll = () => {
    if (closed) return;
    closed = true;
    if (vertexSession) {
      try {
        vertexSession.close();
      } catch {
        // Ignore close errors
      }
      vertexSession = null;
    }
    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
    }
  };

  ws.on("close", closeAll);
  ws.on("error", closeAll);

  ws.on("message", async (rawData) => {
    if (closed) return;
    let msg;
    try {
      msg = JSON.parse(rawData.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "stop") {
      closeAll();
      return;
    }

    if (msg.type === "start") {
      if (vertexSession || connecting) return;

      if (!project) {
        safeSendJson(ws, {
          type: "fallback",
          reason: "missing_project",
          message:
            "Vertex AI is not configured. Falling back to standard voice mode.",
        });
        closeAll();
        return;
      }

      connecting = true;
      const lang =
        typeof msg.languageCode === "string" && LANGUAGE_NAMES[msg.languageCode]
          ? msg.languageCode
          : "en-IN";
      const voiceName = pickVoiceName(msg.voiceGender);
      const systemInstruction = buildSystemInstruction(lang, msg.topic);
      console.log(
        JSON.stringify({
          event: "vertex_live_start",
          lang,
          voiceName,
          location,
        })
      );

      try {
        const ai = new GoogleGenAI({
          vertexai: true,
          project,
          location,
        });

        let readySent = false;
        const sendReadyOnce = () => {
          if (readySent || closed) return;
          readySent = true;
          console.log(
            JSON.stringify({
              event: "vertex_live_ready",
              lang,
              voiceName,
            })
          );
          safeSendJson(ws, {
            type: "ready",
            model,
            location,
            voiceName,
          });
        };

        vertexSession = await ai.live.connect({
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
            systemInstruction,
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                disabled: false,
                startOfSpeechSensitivity:
                  StartSensitivity.START_SENSITIVITY_LOW,
                endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
                prefixPaddingMs: 300,
                silenceDurationMs,
              },
            },
          },
          callbacks: {
            onopen: () => {},
            onmessage: (serverMsg) => {
              if (closed) return;
              if (serverMsg?.setupComplete && vertexSession) {
                sendReadyOnce();
              }
              const content = serverMsg?.serverContent;
              if (!content) return;

              if (content.interrupted) {
                safeSendJson(ws, { type: "interrupted" });
              }

              if (
                content.inputTranscription &&
                typeof content.inputTranscription.text === "string" &&
                content.inputTranscription.text
              ) {
                safeSendJson(ws, {
                  type: "input_transcript",
                  text: content.inputTranscription.text,
                });
              }

              if (
                content.outputTranscription &&
                typeof content.outputTranscription.text === "string" &&
                content.outputTranscription.text
              ) {
                safeSendJson(ws, {
                  type: "output_transcript",
                  text: content.outputTranscription.text,
                });
              }

              const parts = content.modelTurn?.parts;
              if (Array.isArray(parts)) {
                for (const part of parts) {
                  const inlineData = part?.inlineData;
                  if (
                    inlineData &&
                    typeof inlineData.data === "string" &&
                    typeof inlineData.mimeType === "string" &&
                    inlineData.mimeType.startsWith("audio/")
                  ) {
                    safeSendJson(ws, {
                      type: "audio",
                      data: inlineData.data,
                      mimeType: inlineData.mimeType,
                    });
                  }
                }
              }

              if (content.turnComplete) {
                safeSendJson(ws, { type: "turn_complete" });
              }
            },
            onerror: (err) => {
              if (closed) return;
              const reason =
                err && typeof err === "object" && "message" in err
                  ? String(err.message).slice(0, 120)
                  : "vertex_error";
              console.warn(
                JSON.stringify({ event: "vertex_live_error", reason })
              );
              safeSendJson(ws, {
                type: "fallback",
                reason: "vertex_connect_failed",
                message:
                  "Vertex AI live audio connection failed. Falling back to standard voice mode.",
              });
              closeAll();
            },
            onclose: (ev) => {
              console.log(
                JSON.stringify({
                  event: "vertex_live_close",
                  code: ev && typeof ev.code === "number" ? ev.code : null,
                })
              );
              closeAll();
            },
          },
        });

        if (Array.isArray(msg.history) && msg.history.length > 0) {
          const turns = msg.history
            .slice(-8)
            .filter((t) => t && typeof t.text === "string" && t.text.trim())
            .map((t) => ({
              role: t.role === "assistant" ? "model" : "user",
              parts: [{ text: String(t.text).trim().slice(0, 1200) }],
            }));
          if (turns.length > 0) {
            try {
              vertexSession.sendClientContent({
                turns,
                turnComplete: false,
              });
            } catch {
              // Ignore history seeding failures so live session proceeds cleanly
            }
          }
        }

        connecting = false;
        sendReadyOnce();
      } catch (err) {
        connecting = false;
        const reason =
          err instanceof Error ? err.message.slice(0, 120) : "connect_threw";
        console.warn(
          JSON.stringify({ event: "vertex_live_connect_failed", reason })
        );
        safeSendJson(ws, {
          type: "fallback",
          reason: "vertex_connect_failed",
          message:
            "Could not connect to Vertex AI Live API. Falling back to standard voice mode.",
        });
        closeAll();
      }
      return;
    }

    if (!vertexSession) return;

    if (msg.type === "audio" && typeof msg.data === "string" && msg.data) {
      try {
        vertexSession.sendRealtimeInput({
          media: {
            data: msg.data,
            mimeType:
              typeof msg.mimeType === "string" && msg.mimeType.trim()
                ? msg.mimeType.trim()
                : "audio/pcm;rate=16000",
          },
        });
      } catch {
        safeSendJson(ws, {
          type: "error",
          message: "Failed to stream audio chunk.",
        });
      }
      return;
    }

    if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
      try {
        vertexSession.sendClientContent({
          turns: [{ role: "user", parts: [{ text: msg.text.trim() }] }],
          turnComplete: true,
        });
      } catch {
        safeSendJson(ws, {
          type: "error",
          message: "Failed to send text turn.",
        });
      }
      return;
    }

    if (msg.type === "end_turn") {
      try {
        vertexSession.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore end-of-stream errors
      }
    }
  });
});

server.listen(port, () => {
  console.log(
    `[vertex-live-proxy] listening on port ${port} (${WS_PATH}) configured=${Boolean(project)}`
  );
});
