# KYR (Know Your Right) — Demo-Day Checklist

**Team:** Nellai Habitants

---

## 1. Backup Recording
- [ ] Record the full end-to-end demo:
  - [ ] Voice question in Marathi (e.g., unpaid wages) with spoken reply
  - [ ] Live Case Status lookup by CNR
  - [ ] Follow-up question: `"What does this stage mean?"`
  - [ ] Emergency banner example (showing helplines `112`, `181`, `1098`, `15100`)
  - [ ] **Check my records** with **Hide names** toggled ON
  - [ ] Hands-free (`"Hey Kural"`) wake-word interaction
- [ ] Export as MP4 to `demo/KYR-Backup-Demo.mp4`.
- [ ] Test that `demo/KYR-Backup-Demo.mp4` plays cleanly offline on the presentation laptop.

## 2. Wispr Flow Story
- [ ] Note which parts were dictated with Wispr Flow:
  - [ ] Prompts & feature specs
  - [ ] `README.md` / documentation drafts
  - [ ] Pitch script
  - [ ] Commit messages
- [ ] Paste 2–3 Wispr Flow screenshots into your pitch/appendix folder.
- [ ] One-sentence pitch hook: *"We built KYR using voice-first dictation in Wispr Flow—turning spoken ideas directly into code and docs, just like KYR turns spoken citizen questions into plain-language legal information."*

## 3. Day-Before Checks
- [ ] Check eCourtsIndia credit balance.
- [ ] Check Sarvam AI credit balance.
- [ ] Verify `/api/health` on the hosted link returns `200` with expected providers.
- [ ] Test the app on a phone hotspot.
- [ ] Fully charge laptop, phone, and backup battery/mic.
- [ ] Open the hosted link on a second phone as a live backup.

## 4. Pitch Outlines (Grounded Claims Only)

### 60-Second Pitch
1. **Problem:** Everyday legal questions (unpaid wages, consumer refunds, FIRs, court dates) are hard to navigate in English legal jargon.
2. **Solution:** KYR is a voice-first legal information web app in 5 Indian languages (English, Hindi, Marathi, Tamil, Bengali) with no login required.
3. **Live Demo / Features:** Speak a question, hear plain-language legal information grounded in Indian statutes and NALSA 15100, look up court records with **Hide names** privacy protection, download hearing `.ics` reminders, and print checklists.
4. **Safety & Privacy:** Multilingual emergency/self-harm detection, no persistent server database, and automatic fallbacks down to Demo Mode.

### 3-Minute Pitch
1. **Context & Access:** Why voice-first matters across 5 Indian languages; information only, never legal advice.
2. **Voice & AI Pipeline:** Sarvam STT/TTS (with speaking speed control) + Groq/Gemini/Anthropic waterfall + eCourtsIndia Acts & Case APIs + browser Web Speech & Demo Mode fallbacks.
3. **Live Walkthrough:** Marathi wage question -> Case lookup + `.ics` calendar & printable checklist -> Check my records with Hide names -> Emergency helpline card.
4. **Privacy & Safeguards:** No names/CNRs sent to AI, 3-distinct-names/30-min search cap, two-choice search consent, `secrets:check` + `gitleaks` CI.
5. **Next Steps:** Advocate review (`docs/legal-review-packet.md`) and native-speaker translation review (`docs/translation-review.csv`).

## 5. Likely Judge Questions (Honest Answers)
- **Privacy:** KYR has no persistent server database; chat history lives in tab memory, court lookups are cached in RAM for 10 minutes, and no party names or CNRs are sent to AI providers.
- **Misuse of name search:** Two-choice consent (searching someone else's name auto-enables Hide names, disables CSV/Copy summary, and caps displayed names), plus 5 searches/10 min and 3 distinct names/30 min server limits.
- **Accuracy:** Grounded in eCourtsIndia Acts & Sections and local statute summaries (`data/laws/*.txt`), with explicit disclaimers to verify on `ecourts.gov.in` and consult a lawyer or NALSA `15100`.
- **Who pays:** Configurable unit-cost model (`docs/cost-per-conversation.md`) suited for project-funded pilots, DLSA/NGO partners, or sponsored deployments.
- **What happens when the AI is wrong:** Every response carries an "information only, not legal advice" disclaimer, emergency queries trigger deterministic helpline banners, and users are directed to NALSA `15100`.
- **Legal review status:** Honestly marked as `draft` in the UI (`LEGAL_REVIEW_STATUS = "draft"`, `TRANSLATION_REVIEW_STATUS = "draft"`) with `docs/legal-review-packet.md` prepared for advocate sign-off.
