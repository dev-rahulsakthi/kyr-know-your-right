# KYR (Know Your Right) — Voice-First Legal Information for India

**Team:** Nellai Habitants

> **Disclaimer:** Information only, not legal advice. KYR never gives legal advice, predicts case outcomes, drafts documents, or files cases. Free legal aid: **NALSA Helpline 15100**.

---

## Project Description

**KYR (Know Your Right)** is a mobile-first, voice-first legal information web application designed for citizens in India. Users can speak or type in **Hindi (`hi-IN`)**, **Marathi (`mr-IN`)**, **Tamil (`ta-IN`)**, **Bengali (`bn-IN`)**, or **English (`en-IN`)** to understand their basic legal rights, statutory sections, general steps people usually take, and free government legal aid contacts.

Users can also look up a real **CNR (Case Number Record)** or search public District & High Court records by name via the **eCourtsIndia Partner API**, open full case details or plain-language explanations in an in-memory chat, and ask follow-up questions in simple language.

---

## Features

- **Voice-First Multilingual Interface**: Tap-to-speak and tap-to-stop with 16 kHz mono WAV recording (auto-stops at 29 seconds) powered by **Sarvam Speech-to-Text (`saaras:v3`)** and **Sarvam Text-to-Speech (`bulbul:v3`)**, with automatic fallback to the browser **Web Speech API** when `SARVAM_API_KEY` is not set.
- **Plain-Language Legal Information**: Powered by **Groq** (`qwen/qwen3.8-27b`) → **Google Gemini** (`@google/genai`) → **Anthropic Claude** (`@anthropic-ai/sdk`) → **Local Law Fallback**, grounded in statutory sections fetched from the **eCourtsIndia Acts & Sections API** and NALSA/legal-aid process summaries (`data/laws/*.txt`, also used as a clearly labelled non-AI fallback when no AI key or Law API is available).
- **Non-AI Local Fallback**: Works without LLM API keys using verbatim plain-language law summaries from `data/laws/*.txt` (with verified helplines NALSA 15100 and 112), or an explicit unavailable notice when no local summary matches.
- **Live Case Status & Case-Aware Chat**: Look up public court records by 16-character CNR via **eCourtsIndia** (`webapi.ecourtsindia.com`), hear the plain-language summary read aloud, and ask case-specific follow-up questions. Results are cached in server memory for 10 minutes.
- **Check my records (eCourtsIndia v2)**: Single-purpose in-app search for possible matching District & High Court cases by name, optional state/district, role, status, and exact/fuzzy match mode via `webapi.ecourtsindia.com/api/partner/v2/search` (with free Facet Catalog `/v2/facets/full` cached by ETag), client-side tabs/filters/sorting, optional CSV export (with confirmation), and in-chat case details & plain-language explanations.
  - **Safeguards & privacy**: Users must confirm whether they are searching their own name or someone else's name with permission (which automatically enables **Hide names**, disables CSV/Copy summary, and limits displayed party names). Server-side rate limiting caps searches to 5 per 10 minutes and 3 distinct names per 30 minutes per client. No party names, advocate names, judge names, or CNRs are ever sent to AI providers.
  - **Limits & credits**: Results are capped at **500 matches** per search (`pageSize=100`, up to 5 pages). Name matches can be wrong (many people share the same name) and online records can be incomplete or delayed. There is no public nationwide police/FIR name search.
- **Cyber Fraud Help** (`?tab=cyber`): A 5-step guide for victims of online fraud. KYR **does not file complaints**: the victim files on [cybercrime.gov.in](https://cybercrime.gov.in) or calls **1930** themselves, because the portal needs their own mobile number and OTP and offers no public API.
  1. **Tell us**: the user speaks or types what happened. `POST /api/cyber` (`action: "intake"`) pulls out the fraud type, date and time, amount, UTRs, and the scammer's phone, UPI ID, links and accounts using the AI chain. A regex pass (`src/lib/cyber-fraud.ts`) works without AI, and any identifier the AI returns that the user never said is dropped.
  2. **Check details**: an editable form showing a list of missing fields, plus a red **Call 1930 now** banner when money was lost within the last 72 hours or the date is unknown. A safety banner (112) appears for sextortion or self-harm signals.
  3. **Evidence**: a checklist matched to the fraud type.
  4. **Report**: the answers in the portal's field order, each with a copy button, a suggested category, and a letter to the user's bank with [placeholders] for their own details.
  5. **Follow up**: acknowledgement, FIR or bank numbers, with check dates at 7, 14 and 30 days, a calendar (.ics) download, and a status explainer (`action: "status"`) that strips numbers before anything is sent to AI. It links to Case status once a CNR exists.
  - **Voice all the way through:** saying or typing a fraud report in chat ("I was cheated, ₹25,000 went from my account", in any of the 5 languages) opens this screen automatically. KYR speaks the summary and the 1930 alert, then asks for each missing detail by voice and fills only the empty fields, never overwriting what the user typed. Evidence, portal steps and status explanations can be read aloud, and the status can be spoken.
  - Nothing is stored on KYR's servers. Saving to the browser's `localStorage` is opt-in ("Save on this device"), and **Clear my data** erases it.
- **Never-fail answers:** if every configured AI provider fails (rate limits, bad keys, outages), chat answers from the labelled local law summaries instead of showing an error. A rate-limited provider is retried once, then the next one takes over.
- **Help Screen**: Free legal aid helplines (NALSA 15100, Police 112, Women Helpline 181, Childline 1098, Consumer Helpline 1915, Labour Department) and a 3-step guide.
- **Privacy by Design (aligned with DPDP Act 2023 principles)**: KYR has no persistent database and does not save your questions, audio, or case records to disk. Lightweight UI preferences (`handsFreeDefault`, `voiceReplies`, `voiceGender`, `handsFreeConsentGiven`, `uiLanguage`) are stored locally in browser `localStorage` (with in-memory fallback).
- **Hands-Free Mode (`"Hey Kural"`) & Spoken Replies**: Uses Porcupine on-device wake detection when `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` is configured, or the browser's `SpeechRecognition` API (which in Chrome may send wake-listening audio to Google's speech service). KYR never sends wake-listening audio to KYR servers or Sarvam.

---

## Data Flow

| What you enter | Where it goes | How long it is kept |
| :--- | :--- | :--- |
| **Questions & attachments** | Sent from KYR's server to the configured AI provider (**Groq**, **Gemini**, or **Anthropic**). No party names or CNRs are included in case explanations. | Kept in your browser tab memory only; cleared when you close the tab or click **Clear my data**. |
| **Voice audio** | Sent to **Sarvam AI** (`saaras:v3`) for transcription (or processed by your browser's Web Speech API if Sarvam is not configured). | Not stored on disk or logged by KYR. |
| **Case CNR or name search** | Sent from KYR's server to **eCourtsIndia** (`webapi.ecourtsindia.com`), a private provider of public court records. | Cached in server memory for up to 10 minutes (keyed by hash), then discarded. |
| **UI preferences** (language, voice toggle) | Saved in your browser's `localStorage`. | Until you click **Clear my data** or clear browser storage. |

---

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full one-page data-flow diagram and [docs/security-notes.md](docs/security-notes.md) for security controls and known gaps. Additional docs: [docs/accessibility.md](docs/accessibility.md), [docs/cost-per-conversation.md](docs/cost-per-conversation.md), [docs/deploy.md](docs/deploy.md), [docs/voice-setup.md](docs/voice-setup.md), and [docs/demo-day-checklist.md](docs/demo-day-checklist.md).

## Offline Shell (PWA)

KYR can be installed as a Progressive Web App (`public/manifest.webmanifest` + `public/sw.js`). The service worker caches only KYR's own static app pages and `/offline.html` (which displays verified free legal aid and emergency helplines). It never caches `/api/` responses, questions, audio, or case numbers.

## Opt-in Aggregate Usage Counters

By default, KYR records zero analytics. For pilot deployments, operators can opt in by setting `KYR_COUNTERS=on` and a bearer token `KYR_STATS_TOKEN` (plus optional `KYR_COUNTERS_DIR`). Only anonymous daily event totals (`chat_turn`, `chat_fallback`, `chat_emergency`, `stt_request`, `tts_request`, `case_lookup`, `records_search`, `local_law_hit`, `ai_fallback`, `error_5xx`) are counted in memory and flushed at most once per minute — no IPs, User-Agents, cookies, questions, names, or CNRs are ever stored. `GET /api/stats` requires `Authorization: Bearer <KYR_STATS_TOKEN>` (returning `404` when `KYR_STATS_TOKEN` is unset) and suppresses buckets under 5 when the day's total is under 20.

## Responsive & Accessibility Tests

Run `npm run test:responsive` locally (outside a restricted sandbox) to verify viewports from `320x568` to `2560x1440`, landscape phones (`844x390`), 200% zoom, keyboard-on-screen (`390x400`), all 5 languages, and `>= 44x44px` touch targets across Chromium, Firefox, and WebKit (kept separate from `npm run verify` due to multi-browser runtime).

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS (mobile-first, large fonts, high contrast).
  - Client-side `AudioContext` + WAV encoder converts microphone audio to 16 kHz mono WAV (max 29s) before sending to `/api/stt`.
  - Browser Web Speech API (`SpeechRecognition` & `speechSynthesis`) fallback when `SARVAM_API_KEY` is absent.
- **Backend**: Next.js API routes only (all API keys remain strictly server-side):
  - `POST /api/stt` — Proxies audio to Sarvam Speech-to-Text (`saaras:v3`).
  - `POST /api/tts` — Splits text into <=2500-char sentence chunks and calls Sarvam Text-to-Speech (`bulbul:v3`).
  - `POST /api/chat` — Fetches relevant statutory sections from eCourtsIndia Acts & Sections API (with local `data/laws/*.txt` for fallback), injects anonymized case context if loaded, and queries AI providers in order: **Groq → Gemini → Anthropic → Local Law Fallback**.
  - `GET /api/case?cnr=...` — Validates 16-char CNR (`/^[A-Z]{4}[0-9]{12}$/`), checks 10-minute in-memory cache, and queries `GET https://webapi.ecourtsindia.com/api/partner/case/{cnr}`.
  - `POST /api/records/search`, `GET /api/records/facets` — eCourtsIndia v2 search and facets with server-side rate limiting. Case details for a result card use `GET /api/case?cnr=...&includeProvisions=1`, and a user-confirmed refresh uses `POST /api/case` with `{"action":"refresh"}`.
  - `POST /api/cyber` — Cyber fraud help: `action: "intake"` turns the user's description into portal-ready fields; `action: "status"` explains a complaint status (identifiers removed first).
  - `GET /api/health` — Reports configuration status without exposing keys.

---

## Environment Variables

**The app works with any supported LLM key (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`) and `ECOURTS_API_KEY`** (voice automatically uses the browser Web Speech API when `SARVAM_API_KEY` is omitted). If no AI key is set, the app uses the **Local Law Fallback** (`data/laws/*.txt`).

| Variable | Required | Default | Description | Where to get it |
| :--- | :--- | :--- | :--- | :--- |
| `GROQ_API_KEY` | Optional (tried 1st) | *(empty)* | Groq API key for low-latency legal Q&A. | [console.groq.com](https://console.groq.com) |
| `GROQ_MODEL` | Optional | `qwen/qwen3.8-27b` | Groq model ID. | [console.groq.com](https://console.groq.com) |
| `GEMINI_API_KEY` | Optional (tried 2nd) | *(empty)* | Google Gemini API key. | [aistudio.google.com](https://aistudio.google.com) |
| `GEMINI_MODEL` | Optional | `gemini-3.8-flash` | Gemini model ID used by `@google/genai`. | [aistudio.google.com](https://aistudio.google.com) |
| `GEMINI_FALLBACK_MODELS` | Optional | *(empty)* | Comma-separated fallback Gemini model IDs to try in order. | [aistudio.google.com](https://aistudio.google.com) |
| `ANTHROPIC_API_KEY` | Optional (tried 3rd) | *(empty)* | Anthropic API key for Claude responses. | [console.anthropic.com](https://console.anthropic.com) |
| `ANTHROPIC_MODEL` | Optional | `claude-sonnet-5-5` | Claude model ID used by `@anthropic-ai/sdk`. | [console.anthropic.com](https://console.anthropic.com) |
| `SARVAM_API_KEY` | Optional | *(empty)* | Sarvam AI API subscription key for STT & TTS. Falls back to browser Web Speech API if unset. | [dashboard.sarvam.ai](https://dashboard.sarvam.ai) |
| `ECOURTS_API_KEY` | Optional (for Case Status & Records) | *(empty)* | Bearer token (`eci_live_...`) for eCourtsIndia APIs. | [ecourtsindia.com](https://ecourtsindia.com) |
| `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` | Optional (on-device wake word) | *(empty)* | Public Picovoice AccessKey for `@picovoice/porcupine-web`. | [console.picovoice.ai](https://console.picovoice.ai) |

> **Privacy Note for Demos:** Free AI tiers may use prompts to improve the provider's products, so **do not enter real personal data in demos**. Never commit `.env` to version control. Copy `.env.example` to `.env` for local configuration.

---

## Local Run Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment (optional for Local Fallback):**
   ```bash
   cp .env.example .env
   ```
   Fill in your API keys in `.env` as needed.
3. **Start the development server:**
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Docker Steps

1. **Copy `.env.example` to `.env`** (optional — `docker compose up --build` works even without a `.env` file, starting with Local Fallback):
   ```bash
   cp .env.example .env
   ```
2. **Build and start the container:**
   ```bash
   docker compose up --build
   ```
3. Open [http://localhost:3000](http://localhost:3000).

---

## Tests & Verification

Run all automated checks locally before committing:

```bash
npm run verify
```

Individual scripts:
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm test` — Unit tests (records privacy/filtering, hands-free, i18n, safety detector, secrets check)
- `npm run i18n:check` — Checks for hardcoded untranslated strings
- `npm run secrets:check` — Scans tracked and untracked files for secret-like patterns
- `npm run lint` — ESLint check
- `npm run test:e2e` — Playwright end-to-end tests (requires running dev/prod server or port 3000 binding)

### Pre-Commit Hook Suggestion

To prevent accidental secret commits, add a local git hook (`.git/hooks/pre-commit` or via `npx husky`):

```sh
#!/bin/sh
npm run secrets:check
```

---

## Known Limitations

- **30-Second Voice Limit**: Sarvam's real-time STT endpoint accepts up to 30 seconds of audio; the recorder automatically stops at 29 seconds.
- **On-device wake word (Picovoice) is not bundled**: Chrome speech recognition is used and may need 'Hey Kural' to be repeated.
- **Browser Web Speech Fallback**: When `SARVAM_API_KEY` is not set, speech recognition/synthesis depends on browser support (best in Chrome/Edge).
- **eCourtsIndia Record Freshness**: Public court records from eCourtsIndia may be delayed; verify critical dates on `ecourts.gov.in`.
- **Draft Review Status**: Legal summaries and non-English translations are currently in draft status pending formal legal and native-speaker review.
- **Information Only**: Responses are strictly general legal information.

---

## Disclaimer

**Information only, not legal advice.** KYR (Know Your Right) does not provide legal advice, predict case outcomes, draft legal documents, or file cases. For legal representation or advice on your specific situation, please contact a qualified lawyer or **NALSA Free Legal Aid at 15100**.
