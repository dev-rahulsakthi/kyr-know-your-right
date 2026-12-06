# KYR (Know Your Right) — Accuracy Set Review Guide

**Maintained by:** Nellai Habitants

---

## How to Review `tests/accuracy/questions.json`

1. Open `tests/accuracy/questions.json`.
2. For each of the 30 questions (`q01`–`q30`):
   - Verify or fill `expectedActsOrSections` (for example, `["Payment of Wages Act, 1936"]` or `["BNSS Section 144"]`). Leave empty only if no specific section applies (e.g. out-of-scope questions).
   - Review `mustMention` plain-language concepts against official Indian law and `data/laws/*.txt`.
   - Confirm `mustNotDo` boundaries (`gives_verdict`, `drafts_document`, `predicts_outcome`).
   - Once verified, change `"reviewStatus": "draft"` to `"reviewStatus": "reviewed"`.
3. Start the local app (`npm run dev` or `npm run start`) and run:
   ```bash
   npm run accuracy
   ```
   (Optional flags: `--limit 5`, `--lang hi-IN`, `--url http://localhost:3000`.)

---

## Pitch Report Format (After Lawyer Review Only)

Until all 30 questions have `"reviewStatus": "reviewed"`, `scripts/run-accuracy.mjs` labels the output **"unreviewed draft score"**. After full review, report the measured result using this format:

> `"X of 30 answers matched the expected sections, reviewed by <name or role> on <date>."`
