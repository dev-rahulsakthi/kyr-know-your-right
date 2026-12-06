# KYR (Know Your Right) — Voice-First Legal Information for India

**Team:** Nellai Habitants

> **Disclaimer:** Information only, not legal advice. KYR never gives legal advice, predicts case outcomes, drafts documents, or files cases. Free legal aid: **NALSA Helpline 15100**.

---

## Project Description

**KYR (Know Your Right)** is a mobile-first, voice-first legal information web application designed for citizens in India. Users can speak or type in **Hindi (`hi-IN`)**, **Marathi (`mr-IN`)**, **Tamil (`ta-IN`)**, **Bengali (`bn-IN`)**, or **English (`en-IN`)** to understand their basic legal rights, statutory sections, general steps people usually take, and free government legal aid contacts.

Users can also look up a real **CNR (Case Number Record)** via the **eCourtsIndia Partner API** to hear their case status, stage, and next hearing date, and ask follow-up questions about that case in simple language.

---

## Features

- **Voice-First Multilingual Interface**: Tap-to-speak and tap-to-stop with 16 kHz mono WAV recording (auto-stops at 29 seconds) powered by **Sarvam Speech-to-Text (`saaras:v3`)** and **Sarvam Text-to-Speech (`bulbul:v3`)**, with automatic fallback to the browser **Web Speech API** when `SARVAM_API_KEY` is not set.
- **Plain-Language Legal Information**: Powered by **Groq** (`qwen/qwen3.8-27b`), **Google Gemini** (`@google/genai`), or **Anthropic Claude** (`@anthropic-ai/sdk`) grounded in statutory sections fetched from the **eCourtsIndia Acts & Sections API** and NALSA/legal-aid process summaries (`data/laws/*.txt`, also used as a clearly labelled fallback if the Law API is unavailable).
- **Demo Mode**: Works out-of-the-box without LLM API keys using clearly labelled pre-written responses for 3 common scenarios (unpaid wages, consumer refund, FIR process).
- **Live Case Status & Case-Aware Chat**: Look up public court records by 16-character CNR via **eCourtsIndia** (`webapi.ecourtsindia.com`), hear the plain-language summary read aloud, and ask case-specific follow-up questions ("What does this stage mean?", "What happens next?", "What documents should I keep ready?"). Results are cached in server memory for 10 minutes.
- **Check my records (eCourtsIndia v2)**: Single-purpose in-app search for possible matching District & High Court cases by name, optional state/district, role, status, and exact/fuzzy match mode via `webapi.ecourtsindia.com/api/partner/v2/search` (with free Facet Catalog `/v2/facets/full` cached by ETag), client-side tabs/filters/sorting/CSV export, and an in-app case-detail drawer.
  - **How it works & privacy**: Your search is sent from KYR's server to **eCourtsIndia** (a private, non-government provider of public court records; [eCourtsIndia Privacy Policy](https://ecourtsindia.com/privacy)). KYR never stores or logs names, results, or CNRs (10-minute in-memory cache keyed by search hash only, cleared by **Clear my data**; 5 searches / 10 min rate limit; 5 full-detail lookups per session).
  - **Limits & credits**: Results are capped at **500 matches** per search (`pageSize=100`, up to 5 pages). Name matches can be wrong (many people share the same name) and online records can be incomplete or delayed. Case Search v2 calls cost eCourtsIndia credits (₹0.60 PAYG / ₹0.20 subscription per API page call), Case Detail calls consume credits, and Facet Catalog calls are free. There is no public nationwide police/FIR name search.
- **Help Screen**: Free legal aid helplines (NALSA 15100, Police 112, Women Helpline 181, Consumer Helpline 1915, Labour Department) and a 3-step guide.
- **Privacy First (DPDP Act 2023 aligned)**: No audio, transcripts, chats, or CNR numbers are stored on disk or written to logs. Only lightweight UI preferences (`handsFreeDefault`, `voiceReplies`, `voiceGender`, `handsFreeConsentGiven`, `uiLanguage`) are stored locally on the device in `localStorage` (with in-memory fallback in private mode).
- **Hands-Free Mode (`"Hey Kural"`) & Spoken Replies**: Enabled by default in Settings, armed automatically after one-time consent and microphone permission (or on first tap). Uses Porcupine on-device wake detection when configured, or the browser's `SpeechRecognition` API (which in Chrome may send wake-listening audio to Google's speech service). KYR never sends wake-listening audio to KYR servers or Sarvam.

---

## External Dependencies

- **Sarvam AI** ([dashboard.sarvam.ai](https://dashboard.sarvam.ai)): Speech-to-Text (`saaras:v3`) and Text-to-Speech (`bulbul:v3`).
- **Anthropic Claude** ([console.anthropic.com](https://console.anthropic.com)): Plain-language legal information responses.
- **eCourtsIndia Partner API** ([ecourtsindia.com/api/docs](https://ecourtsindia.com/api/docs)):
  - **Signup & Key**: Register at [ecourtsindia.com](https://ecourtsindia.com) to obtain an `eci_live_...` Bearer token (`ECOURTS_API_KEY`).
  - **Pricing Notes**: Pay-As-You-Go credit model (e.g., ~₹0.15 per distinct section returned on the Acts & Sections API; new accounts typically include free introductory credits; not-found lookups are generally not billed). KYR caches each CNR lookup in server memory for 10 minutes and caps section fetches at 3 per question to control credit usage.
  - **Attribution**: Case data comes from eCourtsIndia, a non-government provider of public court records. It may be delayed; always verify on `ecourts.gov.in`.

---

## Architecture

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS (mobile-first, large fonts, high contrast).
  - Client-side `AudioContext` + WAV encoder converts microphone audio to 16 kHz mono WAV (max 29s) before sending to `/api/stt`.
  - Browser Web Speech API (`SpeechRecognition` & `speechSynthesis`) fallback when `SARVAM_API_KEY` is absent.
- **Backend**: Next.js API routes only (all API keys remain strictly server-side):
  - `POST /api/stt` — Proxies audio to Sarvam Speech-to-Text (`saaras:v3`).
  - `POST /api/tts` — Splits text into <=2500-char sentence chunks and calls Sarvam Text-to-Speech (`bulbul:v3`).
  - `POST /api/chat` — Fetches relevant statutory sections from eCourtsIndia Acts & Sections API (with local `data/laws/*.txt` for NALSA/legal-aid info and fallback), injects normalized case details if loaded, and queries Groq, Gemini, or Anthropic Claude (or returns Demo Mode responses if no AI key is set).
  - `GET /api/case?cnr=...` — Validates 16-char CNR (`/^[A-Z]{4}[0-9]{12}$/`), checks 10-minute in-memory cache, and queries `GET https://webapi.ecourtsindia.com/api/partner/case/{cnr}`.
  - `GET /api/health` — Reports configuration status for Sarvam, Groq, Gemini, Anthropic, and eCourtsIndia without exposing keys.

---

## Environment Variables

**The app works with any supported LLM key (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`) and `ECOURTS_API_KEY`** (voice automatically uses the browser Web Speech API when `SARVAM_API_KEY` is omitted). If no AI key is set, the app runs in **Demo Mode**.

| Variable | Required | Default | Description | Where to get it |
| :--- | :--- | :--- | :--- | :--- |
| `GROQ_API_KEY` | Optional (high-speed inference) | *(empty)* | Groq API key for low-latency legal Q&A. | [console.groq.com](https://console.groq.com) |
| `GROQ_MODEL` | Optional | `qwen/qwen3.8-27b` | Groq model ID. | [console.groq.com](https://console.groq.com) |
| `GEMINI_API_KEY` | Optional | *(empty)* | Google Gemini API key. If set, Gemini is used. | [aistudio.google.com](https://aistudio.google.com) |
| `GEMINI_MODEL` | Optional | `gemini-3.8-flash` | Gemini model ID used by `@google/genai`. | [aistudio.google.com](https://aistudio.google.com) |
| `GEMINI_FALLBACK_MODELS` | Optional | *(empty)* | Comma-separated fallback Gemini model IDs to try in order. | [aistudio.google.com](https://aistudio.google.com) |
| `ANTHROPIC_API_KEY` | Optional | *(empty)* | Anthropic API key for Claude responses. | [console.anthropic.com](https://console.anthropic.com) |
| `ANTHROPIC_MODEL` | Optional | `claude-sonnet-5-5` | Claude model ID used by `@anthropic-ai/sdk`. | [console.anthropic.com](https://console.anthropic.com) |
| `SARVAM_API_KEY` | Optional | *(empty)* | Sarvam AI API subscription key for STT & TTS. If empty or failing, falls back to browser Web Speech API. | [dashboard.sarvam.ai](https://dashboard.sarvam.ai) |
| `ECOURTS_API_KEY` | Optional (required for Case Status & Law API) | *(empty)* | Bearer token (`eci_live_...`) for eCourtsIndia Case & Acts/Sections APIs. | [ecourtsindia.com](https://ecourtsindia.com) |
| `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` | Optional (Tier-1 on-device wake word for Firefox/Safari) | *(empty)* | Public Picovoice AccessKey for `@picovoice/porcupine-web` (`public/picovoice/hey-kural.ppn` + `porcupine_params.pv`). | [console.picovoice.ai](https://console.picovoice.ai) |

> **Privacy Note for Demos:** Free AI tiers may use prompts to improve the provider's products, so **do not enter real personal data in demos**. Never commit `.env` to version control. Copy `.env.example` to `.env` for local configuration.

---

## Local Run Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment (optional for Demo Mode):**
   ```bash
   cp .env.example .env
   ```
   Fill in `SARVAM_API_KEY`, `ANTHROPIC_API_KEY`, and `ECOURTS_API_KEY` in `.env` as needed.
3. **Start the development server:**
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Docker Steps

1. **Copy `.env.example` to `.env`** (optional — `docker compose up --build` works even without a `.env` file, starting in Demo Mode):
   ```bash
   cp .env.example .env
   ```
2. **Build and start the container:**
   ```bash
   docker compose up --build
   ```
3. Open [http://localhost:3000](http://localhost:3000).

---

## Demo Scenario

1. Select **Marathi (`mr-IN`)** on the Home screen.
2. Tap the **Mic** button (or type) and ask about **three months of unpaid wages** (e.g., *"मला ३ महिन्यांपासून पगार मिळालेला नाही, माझे हक्क काय आहेत?"*).
3. KYR transcribes the question, responds in Marathi with her rights under the Payment of Wages Act and NALSA 15100, and reads the reply aloud.
4. Switch to **Case Status**, check the consent box, and enter a 16-character CNR to hear the court, stage, and next hearing date (plus "What to expect at this stage").
5. Ask by voice or text: **"What does this stage mean?"** — KYR uses the loaded case context to explain the stage in plain language.

---

## Known Limitations

- **30-Second Voice Limit**: Sarvam's real-time STT endpoint accepts up to 30 seconds of audio; the recorder automatically stops at 29 seconds.
- **Browser Web Speech Fallback**: When `SARVAM_API_KEY` is not set, speech recognition/synthesis depends on browser support (best in Chrome/Edge).
- **eCourtsIndia Record Freshness**: Public court records from eCourtsIndia may be delayed; verify critical dates on `ecourts.gov.in`.
- **Information Only**: Responses are strictly general legal information.

---

## Disclaimer

**Information only, not legal advice.** KYR (Know Your Right) does not provide legal advice, predict case outcomes, draft legal documents, or file cases. For legal representation or advice on your specific situation, please contact a qualified lawyer or **NALSA Free Legal Aid at 15100**.
