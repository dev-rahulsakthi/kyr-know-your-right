# Cyber Fraud Help — Architecture, Data Flow, Facts & Evaluation

## 1. Flow & Five Steps
1. **Tell us**: Voice-first orb (`CyberVoiceStage`), collapsed `"Type instead"` box, `"Do not use AI (private mode)"` toggle, and optional `"Add a screenshot"` (`<= 1600px` JPEG).
2. **Check details**: Editable structured draft (`LiveDetailsCard` + form), `summaryLocal` read aloud, guided missing-detail voice questions (`runGuide`), critical-value read-back confirmation, and RBI working-day window information.
3. **Evidence**: Fraud-type-specific checklist (chats, bank SMS, call logs, payment receipts, bank statement, suspect details, app screenshots, timeline, and do-not-reset guidance).
4. **Report**: Four self-submission channels (**1930** script, **cybercrime.gov.in** copyable fields, **Bank dispute letter** copy/download/`mailto:`, **Police / cyber cell** one-page summary). KYR files nothing; the user submits everything themselves.
5. **Follow up**: In-memory tracker with opt-in 30-day `localStorage`, `.ics` calendar reminders (containing no personal data), plain-language status explainer, and identifier-free family share.

## 2. Data-Flow Table
| Data | Where it goes | Stored on server? | Redaction before AI |
|---|---|---|---|
| Voice audio | Speech-to-text (`/api/stt`, Sarvam) | No | N/A |
| Text replies | Text-to-speech (`/api/tts`, Sarvam / browser) | No | Full account numbers masked to `XXXX1234` |
| Incident story (private mode OFF) | AI provider chain (`Groq -> Gemini -> Claude`) | No | OTP, PIN, CVV, Luhn cards (13–19 digits), PAN, keyword-gated Aadhaar |
| Incident story (private mode ON) | Local browser / Stage A regex only | No | Never leaves device |
| Tracker & reminders | Memory only (optional 30-day `localStorage`) | No | `.ics` contains only `"Check your cyber fraud complaint status"` |

*Designed with the principles of the DPDP Act, 2023 in mind. Not legal advice.*

## 3. Verified Facts & Sources (`src/lib/cyber/facts.ts`, verified `2026-12-12`)
- **1930** (National Cyber Crime Helpline): `https://cybercrime.gov.in`
- **https://cybercrime.gov.in** (National Cyber Crime Reporting Portal): `https://cybercrime.gov.in`
- **112** (Emergency): `https://www.india.gov.in/spotlight/112-india`
- **1098** (Childline): `https://www.childlineindia.org`
- **15100** (NALSA Free Legal Aid): `https://nalsa.gov.in`
- **RBI/2017-18/15 (July 6, 2017)**: 3 working days zero liability (third-party breach), 4–7 working days limited liability, 10 working days shadow reversal — `https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040`
- **Unverified / Subject to Change**: Exact portal menu labels and sub-category names on `cybercrime.gov.in` (marked `"Verify with your bank or the official site"` in the UI).

## 4. Limitations
- Information only, not legal advice; KYR cannot predict recovery outcomes.
- Working-day window excludes Saturdays and Sundays; bank holidays are not counted.
- Speech recognition may mishear noisy audio; users can tap any row or use voice corrections (`"change the amount to 25,000"`).
- AI extraction may miss fields; every AI-returned identifier is verified against the user's input and dropped if not present.

## 5. Evaluation
Run `npm run eval:cyber` against a running server to regenerate `docs/cyber-eval-results.md` (live AI + regex-only baseline).
