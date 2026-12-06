# KYR (Know Your Right) — Security Notes

**Team:** Nellai Habitants

---

## 1. Secret Handling
- All API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `SARVAM_API_KEY`, `ECOURTS_API_KEY`) live only in server environment variables and are never sent to the browser.
- `.env` and `.env.*` (except `.env.example` with empty values) are excluded via `.gitignore` and `.dockerignore`.
- Automated scanning: `npm run secrets:check` (`scripts/check-secrets.mjs`) runs in `npm run verify`, and `.github/workflows/ci.yml` runs `gitleaks/gitleaks-action@v2`.

## 2. Rate Limits & Caches
- **Name search rate limit:** `5` searches per `10` minutes per hashed client IP (`checkRecordsRateLimit` in `src/lib/records-search.ts`).
- **Distinct-name limit:** `3` distinct names per `30` minutes per hashed client IP (`checkDistinctNameLimit` in `src/lib/records-search.ts`).
- **Caches:** 10-minute in-memory TTL keyed by SHA-256 hash; cleared on process restart or **Clear my data**.

## 3. Logging Audit (`console.*` in `src/`)
Searched `src/` for `console.log`, `console.info`, `console.warn`, `console.error`, and `console.debug`:
- `src/lib/llm.ts:97`: `console.warn(JSON.stringify({ provider, model, status, attempt }))` — metadata only, no user text.
- `src/lib/records-search.ts:178`: `console.info("[records-search] endpoint=... status=... code=... elapsed=... attempt=... page=... count=...")` (only when `NODE_ENV === "development"`) — no user text, names, or CNRs.

## 4. Input Validation & Privacy Controls
- **CNR validation:** `/^[A-Z]{4}[0-9]{12}$/`.
- **Size limits:** Chat message max `2,000` chars; attachments max `~5 MB` base64 and allowlisted MIME types (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/plain`); voice recording capped at `29` seconds.
- **AI privacy boundary:** Case explanation payloads (`buildCaseExplainPayloadJson`, `sanitizeCaseForAi`) strip party names, advocate names, judge names, and CNRs before sending to AI providers.
- **Browser-only `.ics` & checklists:** Generated entirely in browser memory with no server calls.

## 5. Dependencies
- Next.js 15, React 19, TypeScript, Tailwind CSS, `sarvamai`, `@google/genai`, `@anthropic-ai/sdk`, `lucide-react`, `framer-motion`, `@picovoice/porcupine-web`, and dev-only `@playwright/test` + `@axe-core/playwright`.

## 6. Known Gaps (Honest Status)
- **No user authentication:** Intended for frictionless public access; rate limits rely on client IP / headers.
- **In-memory limits reset on restart:** Rate-limit and cache maps are per-process in memory (not shared across multiple replicas).
- **Draft legal & translation review:** `LEGAL_REVIEW_STATUS` and `TRANSLATION_REVIEW_STATUS` are `"draft"` pending formal advocate and native-speaker review.
- **Free AI tier data policy:** Free-tier LLM providers may retain/review prompts per their terms; users are warned not to enter sensitive personal data.
