# KYR (Know Your Right) — Cost per Conversation

- **Unit Prices Source:** `src/lib/costs.ts` (all prices start as `null` — fill by hand from each provider's pricing page)
- **Estimator Script:** `npm run cost:estimate` (`scripts/cost-estimate.mjs`)

---

## Formula

For each LLM provider (`groq`, `gemini`, `anthropic`):

- **STT cost** = `(voiceQuestionSeconds / 60) * sarvamSttPerMinute`
- **TTS cost** = `(replyChars / 10000) * sarvamTtsPer10kChars`
- **LLM cost** = `(inputTokensPerQuestion / 1000000) * aiInputPer1MTokens[provider] + (outputTokensPerReply / 1000000) * aiOutputPer1MTokens[provider]`
- **Law sections cost** = `sectionsPerQuestionCap * ecourtsSectionPerCall`

Profiles:
1. **Simple legal question** = `STT + TTS + LLM + Law sections`
2. **Question with case lookup** = `Simple legal question + ecourtsCaseDetailPerCall`
3. **Name search** = `typicalSearchPages * ecourtsSearchPerPage`

---

## Assumptions (Grounded in Server-Enforced Limits)

| Parameter | Value | Code Reference |
| :--- | :--- | :--- |
| `voiceQuestionSeconds` | `12` s (no max cutoff) | `src/lib/audio-recorder.ts` |
| `replyChars` | `650` chars | `src/app/api/tts/route.ts` |
| `inputTokensPerQuestion` | `1200` tokens | `src/app/api/chat/route.ts` |
| `outputTokensPerReply` | `300` tokens | `src/app/api/chat/route.ts` |
| `sectionsPerQuestionCap` | `3` sections (server cap) | `src/lib/ecourts.ts` |
| `typicalSearchPages` | `2` pages (server cap `5` pages / `500` results) | `src/lib/records-search.ts` |

---

## Results Table (Fill After Running `npm run cost:estimate`)

| Profile | Groq | Gemini | Anthropic |
| :--- | :--- | :--- | :--- |
| **Simple legal question** | *(run script)* | *(run script)* | *(run script)* |
| **Question with case lookup** | *(run script)* | *(run script)* | *(run script)* |
| **Name search (2 pages)** | *(run script)* | *(run script)* | *(run script)* |

---

## Who Pays (Options to Decide)

- **The project / team:** Self-funded for pilot/demo usage with strict rate limits and 10-minute in-memory caches.
- **Legal aid partner (DLSA / NGO / law school clinic):** Partner funds API credits for kiosk or paralegal-assisted deployments.
- **Sponsor / grant:** Sponsored API credits for public-interest deployments, using labelled local reference summaries + Web Speech fallback if credits run out.
