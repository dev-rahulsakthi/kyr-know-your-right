# Vertex AI Live Audio Setup

KYR supports real-time, low-latency bidirectional voice conversations powered by the **Vertex AI Gemini Live API** (`gemini-live-2.5-flash-native-audio`). Because Vertex AI uses Google Cloud IAM credentials rather than browser API keys, a lightweight Node.js WebSocket relay (`server/vertex-live-proxy.mjs`) proxies browser audio streams to Vertex AI using Application Default Credentials (ADC).

## 1. Enable the Vertex AI API

```bash
gcloud services enable aiplatform.googleapis.com --project=YOUR_PROJECT_ID
```

## 2. Authenticate with Google Cloud

### Local Development
Authenticate with Application Default Credentials:

```bash
gcloud auth application-default login
```

### Cloud Run / Production
Attach a runtime service account with the **Vertex AI User** (`roles/aiplatform.user`) IAM role to your service—no JSON key file is needed.

## 3. Configure Environment Variables

Set the following in `.env.local` (see `.env.example`):

- `GOOGLE_CLOUD_PROJECT` — Your GCP project ID (required to enable the Live Voice button).
- `GOOGLE_CLOUD_LOCATION` — Vertex AI region (default: `us-central1`).
- `VERTEX_LIVE_MODEL` — Live audio model ID (default: `gemini-live-2.5-flash-native-audio`).
- `VERTEX_LIVE_WS_PORT` — Local relay WebSocket port (default: `3001`).
- `VERTEX_LIVE_SILENCE_MS` — Trailing silence before Vertex ends a turn (default: `1400`). The relay caps this at `2000` ms and reports the effective value as `silenceDurationMs` on `/health`.
- `NEXT_PUBLIC_VERTEX_LIVE_WS_URL` — Optional public `wss://...` URL when deploying the WebSocket relay behind a reverse proxy or separate host.

## 4. Run Locally

Start both the Next.js app and the Vertex Live WebSocket proxy in separate terminals:

```bash
npm run dev
```

```bash
npm run dev:live
```

When `GOOGLE_CLOUD_PROJECT` is configured, a **Live voice** (headphones icon) button appears next to the microphone button in the chat composer.

## 5. Automatic Fallback Behavior

If `GOOGLE_CLOUD_PROJECT` is unset, ADC credentials fail, or the WebSocket relay is unreachable, KYR automatically falls back to the existing turn-based voice pipeline (**Sarvam AI** / **Wispr Flow** / browser Web Speech API) without interrupting the conversation.
