# Pitch Deck Update Notes (`demo/KYR-Pitch-Deck.pdf`)

These notes summarize the updates needed across the 6-slide pitch deck (`demo/KYR-Pitch-Deck.pdf`) to reflect the latest M-series improvements:

- **Slide 1 (Title / Overview)**:
  - Update `"5 Indian Languages (EN · HI · MR · TA · BN)"` -> `"8 Indian Languages (EN · HI · MR · TA · BN + TE · KN · GU draft)"` with automatic spoken-language detection.
  - Add `"Installable PWA (Offline Helplines)"` pill alongside `"DPDP Act 2023 Zero-Storage Design"`.

- **Slide 2 (Problem & Solution)**:
  - Under **Voice-first**, note automatic language detection across Hindi, Marathi, Tamil, Bengali, English, plus Telugu, Kannada, and Gujarati (`Translation in progress`), and `"Hey Kural"` hands-free wake word.
  - Under **Actionable & safe**, mention printable `"What to bring"` checklists per case stage, one-tap `.ics` hearing calendar download, and one-tap helpline cards (`15100`, `112`, `181`, `1098`, `1930`, `1915`).

- **Slide 3 (Target Users & Market Opportunity)**:
  - No structural changes needed; optionally reference `docs/pilot-kit.md` for DLSA / NALSA PLV / CSC clinic onboarding.

- **Slide 4 (Technical Dependencies & Fallbacks)**:
  - Note outbound HTTP retry/timeout wrapper (`src/lib/http.ts`), `/api/health?deep=1` non-billable probes, `ErrorBoundary` recovery, and offline `/offline.html` PWA fallback.
  - Under **Infrastructure & Storage**, note that optional opt-in aggregate daily pilot counters (`KYR_COUNTERS=on`) store only daily event totals (no IPs, names, CNRs, or transcripts) and suppress buckets `<5` when daily total `<20`.

- **Slide 5 (Launch Plan)**:
  - Phase 1: Reference the ready-to-use `docs/pilot-kit.md` (5-language consent drafts, tablet kiosk PWA setup, preflight check) and the 30-question accuracy test harness (`npm run accuracy`).
  - Phase 3: Update language expansion note to reflect that Telugu, Kannada, and Gujarati are already enabled in draft mode, with Malayalam (`ml-IN`), Odia (`od-IN`), and Punjabi (`pa-IN`) supported by the installed Sarvam SDK (`docs/language-support.md`).

- **Slide 6 (Built & Ready Today)**:
  - Update `"5-language UI"` -> `"8-language UI + auto voice detection"`.
  - Add `"Check my records"` (name-based court record search with consent & privacy guardrails) and `"Accessibility"` (speech-rate control, `axe-core` a11y checks, prominent Stop speaking button, 30s recording countdown).
