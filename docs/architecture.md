# KYR (Know Your Right) — Architecture One-Pager

**Team:** Nellai Habitants

---

## Data Flow

```mermaid
flowchart LR
  U["Browser (Next.js Client)"] -->|"Audio WAV (<=29s)"| STT["POST /api/stt"]
  STT -->|"SARVAM_API_KEY"| Sarvam["Sarvam AI (saaras:v3)"]
  U -->|"Question / Case JSON (no names/CNRs)"| Chat["POST /api/chat"]
  Chat -->|"1st: GROQ_API_KEY"| Groq["Groq"]
  Chat -->|"2nd: GEMINI_API_KEY"| Gemini["Google Gemini"]
  Chat -->|"3rd: ANTHROPIC_API_KEY"| Claude["Anthropic Claude"]
  Chat -->|"Fallback"| Demo["Demo Mode + data/laws/*.txt"]
  Chat -->|"Up to 3 sections"| EC["eCourtsIndia Partner API"]
  U -->|"Text + pace"| TTS["POST /api/tts"]
  TTS -->|"SARVAM_API_KEY"| SarvamTTS["Sarvam AI (bulbul:v3)"]
  U -->|"CNR / Name search"| Rec["GET /api/case, POST /api/records/*"]
  Rec -->|"ECOURTS_API_KEY + 10m RAM cache"| EC
  U <-->|"UI preferences only"| LS["Browser localStorage"]
```

---

## API Routes (`src/app/api/`)

| Route | Purpose |
| :--- | :--- |
| `POST /api/stt` | Proxies <=29s 16 kHz mono WAV audio to Sarvam `saaras:v3`; returns `503` with fallback flag if unconfigured. |
| `POST /api/tts` | Splits text into <=2500-char chunks and calls Sarvam `bulbul:v3` with `speaker` and `pace` (`0.5`–`2.0`). |
| `POST /api/chat` | Runs safety check (`hasEmergencySignal`), fetches up to 3 law sections (or `data/laws/*.txt` fallback), injects anonymized case context if provided, and calls Groq -> Gemini -> Anthropic -> Demo Mode. |
| `GET /api/case` | Validates 16-char CNR (`/^[A-Z]{4}[0-9]{12}$/`), checks 10-minute in-memory cache, and fetches eCourtsIndia case details. `includeProvisions=1` adds up to 3 statutory provisions (used for in-chat case cards); `fresh=1` bypasses the cache. |
| `POST /api/case` | `{"action":"refresh","cnr":...}` triggers eCourtsIndia Case Refresh, only after explicit user confirmation. |
| `GET /api/records/facets` | Fetches and caches (`/v2/facets/full`) state & district lists using ETag. |
| `POST /api/records/search` | Validates name (>=3 chars) + consent, enforces rate limit (`5 / 10 min`) and distinct-name limit (`3 / 30 min`), streams eCourtsIndia `/v2/search` up to 500 matches. `DELETE` clears cache. |
| `POST /api/cyber` | Cyber fraud help. `intake`: AI + regex extraction of fraud details (identifiers the user did not say are dropped). `status`: plain-language explanation of a complaint status with numbers redacted before the AI call. Stores nothing. |
| `GET /api/health` | Returns boolean configuration flags and `activeLlm` without exposing keys. |

---

## Secrets & Storage

- **Secrets:** Stored strictly in server environment variables (`GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `SARVAM_API_KEY`, `ECOURTS_API_KEY`), except `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` (optional client-side Porcupine wake word).
- **Persistent storage:** None on the server. Browser `localStorage` (`kyr.settings.v1`) stores only UI preferences (`handsFreeDefault`, `voiceReplies`, `voiceGender`, `speechRate`, `handsFreeConsentGiven`, `uiLanguage`).
- **In-memory caches:** Server caches (case details, search results, facets) expire after **10 minutes** (facets 1 hour) and are cleared on restart or via `DELETE /api/records/search` (**Clear my data**).
