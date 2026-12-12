import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { extractHeuristicDraft } = require("../.test-dist/src/lib/cyber/extract.js");

const BASE_URL = process.env.CYBER_EVAL_URL || "http://127.0.0.1:3000";
const FIXTURES_PATH = path.join(process.cwd(), "tests", "fixtures", "cyber-eval.json");
const COST_INPUTS_PATH = path.join(process.cwd(), "docs", "cost-inputs.json");
const OUTPUT_PATH = path.join(process.cwd(), "docs", "cyber-eval-results.md");

const cases = JSON.parse(fs.readFileSync(FIXTURES_PATH, "utf8"));
const costInputs = fs.existsSync(COST_INPUTS_PATH)
  ? JSON.parse(fs.readFileSync(COST_INPUTS_PATH, "utf8"))
  : {};

async function runPass(privateMode) {
  let fraudHits = 0;
  let amountHits = 0;
  let amountTotal = 0;
  let utrHits = 0;
  let utrTotal = 0;
  let upiHits = 0;
  let upiTotal = 0;
  let phoneHits = 0;
  let phoneTotal = 0;
  let invented = 0;
  const latencies = [];

  for (const c of cases) {
    const t0 = Date.now();
    let d = {};
    if (privateMode) {
      d = extractHeuristicDraft(c.story, {
        today: new Date("2026-12-12T12:00:00Z"),
        languageCode: c.lang,
      });
    } else {
      const res = await fetch(`${BASE_URL}/api/cyber`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "intake",
          description: c.story,
          languageCode: c.lang,
          today: "2026-12-12",
          privateMode: false,
        }),
      });
      const data = await res.json();
      d = data.draft || {};
    }
    latencies.push(Date.now() - t0);
    if (d.fraudType === c.expected.fraudType) fraudHits++;
    if (c.expected.amountInr !== undefined) {
      amountTotal++;
      if (d.totalAmountInr === c.expected.amountInr) amountHits++;
    }
    if (c.expected.utr) {
      utrTotal++;
      if ((d.transactions || []).some((tx) => tx.utr === c.expected.utr)) utrHits++;
    }
    if (c.expected.upi) {
      upiTotal++;
      if ((d.suspect?.upiIds || []).includes(c.expected.upi)) upiHits++;
    }
    if (c.expected.phone) {
      phoneTotal++;
      if ((d.suspect?.phones || []).includes(c.expected.phone)) phoneHits++;
    }
    const allIds = [
      ...(d.suspect?.phones || []),
      ...(d.suspect?.upiIds || []),
      ...(d.transactions || []).map((t) => t.utr).filter(Boolean),
    ];
    for (const id of allIds) {
      if (!c.story.replace(/[\s-]/g, "").toLowerCase().includes(id.toLowerCase())) {
        invented++;
      }
    }
  }

  latencies.sort((a, b) => a - b);
  const medianMs = latencies[Math.floor(latencies.length / 2)] || 0;
  return {
    fraudHits,
    fraudTotal: cases.length,
    amountHits,
    amountTotal,
    utrHits,
    utrTotal,
    upiHits,
    upiTotal,
    phoneHits,
    phoneTotal,
    invented,
    medianMs,
  };
}

const live = await runPass(false);
const regexOnly = await runPass(true);

const fmtCost = (v) => (v === null || v === undefined ? "price missing" : `₹${v}`);
const md = `# Cyber Fraud Evaluation Results

- **Stories evaluated**: ${cases.length} synthetic stories (5 languages + Hinglish)
- **Invented identifiers (live)**: ${live.invented}
- **Invented identifiers (regex-only)**: ${regexOnly.invented}
- **Median latency (live)**: ${live.medianMs} ms
- **Median latency (regex-only)**: ${regexOnly.medianMs} ms

## Accuracy Table

| Field | Live Route | Regex-Only Baseline |
|---|---|---|
| Fraud type | ${live.fraudHits}/${live.fraudTotal} | ${regexOnly.fraudHits}/${regexOnly.fraudTotal} |
| Amount | ${live.amountHits}/${live.amountTotal} | ${regexOnly.amountHits}/${regexOnly.amountTotal} |
| UTR | ${live.utrHits}/${live.utrTotal} | ${regexOnly.utrHits}/${regexOnly.utrTotal} |
| UPI ID | ${live.upiHits}/${live.upiTotal} | ${regexOnly.upiHits}/${regexOnly.upiTotal} |
| Phone | ${live.phoneHits}/${live.phoneTotal} | ${regexOnly.phoneHits}/${regexOnly.phoneTotal} |

## Cost Inputs (\`docs/cost-inputs.json\`)

| Component | Configured Price |
|---|---|
| Sarvam STT (per min) | ${fmtCost(costInputs.sarvamSttPerMinuteInr)} |
| Sarvam TTS (per 1k chars) | ${fmtCost(costInputs.sarvamTtsPer1kCharsInr)} |
| LLM Input (per 1k tokens) | ${fmtCost(costInputs.llmInputPer1kTokensInr)} |
| LLM Output (per 1k tokens) | ${fmtCost(costInputs.llmOutputPer1kTokensInr)} |
`;

fs.writeFileSync(OUTPUT_PATH, md, "utf8");
console.log(md);
