# KYR (Know Your Right) — Deployment & Hosted Link Guide

**Team:** Nellai Habitants

---

## Option A: Container Host (Docker — Recommended)

The repository includes a multi-stage `Dockerfile` (Node 20 Alpine, standalone Next.js build) listening on `PORT=3000` and `HOSTNAME="0.0.0.0"`.

1. Build and push or connect the repository to your container host (e.g., Cloud Run, Railway, Fly.io, Render Docker).
2. Set port to **`3000`** and health check path to **`/api/health`**.
3. Set environment variables (names only — never commit values):
   - `GROQ_API_KEY` *(optional, 1st LLM)*
   - `GROQ_MODEL` *(optional, default `qwen/qwen3.8-27b`)*
   - `GEMINI_API_KEY` *(optional, 2nd LLM)*
   - `GEMINI_MODEL` *(optional, default `gemini-3.8-flash`)*
   - `GEMINI_FALLBACK_MODELS` *(optional)*
   - `ANTHROPIC_API_KEY` *(optional, 3rd LLM)*
   - `ANTHROPIC_MODEL` *(optional, default `claude-sonnet-5-5`)*
   - `SARVAM_API_KEY` *(optional; falls back to browser Web Speech if unset)*
   - `ECOURTS_API_KEY` *(optional; required for Case Status & Check my records)*
   - `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` *(optional; build-time/client wake word key)*

## Option B: Node.js Host

1. Ensure Node.js `20+` is selected.
2. Build command: `npm ci && npm run build`
3. Start command: `npm run start` (uses `PORT` from the host environment; set `HOSTNAME=0.0.0.0` if required by the host).
4. Configure the same environment variables and set the health check path to **`/api/health`**.

---

## Health Check (`/api/health`)

`GET /api/health` returns `{ sarvamConfigured, groqConfigured, geminiConfigured, anthropicConfigured, ecourtsConfigured, demoMode, activeLlm }` with HTTP `200` and no secret values.

## Public Link Constant

When you have a hosted URL, set `PUBLIC_DEMO_URL` in `src/lib/brand.ts` (currently empty `""`, so nothing is shown in the UI).

---

## Pre-Demo Verification Checklist

- [ ] Open `/api/health` on the hosted URL and confirm expected services are `true`.
- [ ] Test a Hindi voice question and verify spoken reply.
- [ ] Test a Case Status lookup by CNR (or Check my records).
- [ ] Open the hosted link on a phone over mobile hotspot and verify layout and audio playback.
