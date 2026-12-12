#!/usr/bin/env node
/**
 * Runs the labelled cyber fraud stories (tests/fixtures/cyber-eval.json)
 * through the live intake API and writes docs/cyber-eval-results.md.
 *
 *   npm run build && npm start        # in another terminal
 *   npm run eval:cyber                # BASE_URL defaults to http://localhost:3000
 *
 * Compares the full pipeline (AI + regex merge) with the regex extractor
 * alone, field by field, and counts identifiers the story never contained.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = process.cwd();
const { extractHeuristicDraft } = require(path.join(root, ".test-dist/src/lib/cyber-fraud.js"));
const { EVAL_FIELDS, scoreDraft, tally } = require(path.join(root, ".test-dist/src/lib/cyber-eval.js"));

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const DELAY_MS = Number(process.env.EVAL_DELAY_MS || 2500); // stay under free-tier rate limits

const fixture = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/cyber-eval.json"), "utf8"));
// List prices used for the cost estimate. Check groq.com/pricing and
// sarvam.ai/api-pricing before quoting; the conservative figures are used.
const PRICES = {
  usdToInr: 88,
  groqPerMillion: {
    "qwen/qwen3.8-27b": { in: 0.8, out: 4.0 },
    "openai/gpt-oss-120b": { in: 0.33, out: 0.71 },
  },
  sttInrPerHour: 30, // Sarvam saaras
  ttsInrPer10kChars: 30, // Sarvam bulbul v3
  // A voice case: ~45 s of the user speaking (story + answers), and KYR
  // speaking the summary, the 1930 alert and ~3 questions (~700 characters).
  voiceSecondsPerCase: 45,
  spokenCharsPerCase: 700,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const live = [];
const providers = {};
let aiCases = 0;
for (const [i, c] of fixture.cases.entries()) {
  if (i > 0) await sleep(DELAY_MS);
  const started = Date.now();
  const res = await fetch(`${BASE_URL}/api/cyber`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "intake", description: c.text, languageCode: c.lang, today: fixture.today }),
  });
  const data = await res.json();
  if (!res.ok || !data.draft) {
    console.error(`${c.id}: HTTP ${res.status} ${JSON.stringify(data).slice(0, 120)}`);
    process.exitCode = 1;
    continue;
  }
  if (data.aiUsed) aiCases++;
  providers[data.provider || "none (regex only)"] = (providers[data.provider || "none (regex only)"] || 0) + 1;
  const score = scoreDraft(c, data.draft);
  score.ms = Date.now() - started;
  score.aiUsed = Boolean(data.aiUsed);
  score.usage = data.usage || null;
  live.push(score);
  const wrong = EVAL_FIELDS.filter((f) => score.fields[f] === false);
  console.log(`${c.id.padEnd(22)} ${String(score.ms).padStart(5)}ms ${score.aiUsed ? "AI   " : "regex"} ${wrong.length ? "wrong: " + wrong.join(", ") : "all correct"}${score.invented.length ? "  INVENTED: " + score.invented.join(", ") : ""}`);
}

const offline = fixture.cases.map((c) => scoreDraft(c, extractHeuristicDraft(c.text)));
const L = tally(live);
const A = tally(live.filter((s) => s.aiUsed));
const O = tally(offline);
const pct = ({ correct, checked }) => (checked ? `${correct}/${checked} (${Math.round((100 * correct) / checked)}%)` : "n/a");
const LABEL = { fraudType: "Fraud type", amount: "Amount lost", date: "Date (incl. \"yesterday\")", utr: "UTR / transaction id", upi: "Scammer's UPI id", phone: "Scammer's phone" };
const times = live.map((s) => s.ms).sort((a, b) => a - b);
const median = times.length ? times[Math.floor(times.length / 2)] : 0;

const usages = live.map((s) => s.usage).filter(Boolean);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const llmInr = avg(
  usages.map((u) => {
    const p = PRICES.groqPerMillion[u.model] || PRICES.groqPerMillion["qwen/qwen3.8-27b"];
    return ((u.inputTokens * p.in + u.outputTokens * p.out) / 1e6) * PRICES.usdToInr;
  })
);
const sttInr = (PRICES.voiceSecondsPerCase / 3600) * PRICES.sttInrPerHour;
const ttsInr = (PRICES.spokenCharsPerCase / 10000) * PRICES.ttsInrPer10kChars;
const costSection = usages.length
  ? `## Cost per case (estimate)

| Part | Basis | ₹ per case |
|---|---|---|
| AI intake | measured: ${Math.round(avg(usages.map((u) => u.inputTokens)))} input + ${Math.round(avg(usages.map((u) => u.outputTokens)))} output tokens on average (${[...new Set(usages.map((u) => u.model))].join(", ")}) | ${llmInr.toFixed(2)} |
| Speech to text | assumed ${PRICES.voiceSecondsPerCase} s of speech at ₹${PRICES.sttInrPerHour}/hour | ${sttInr.toFixed(2)} |
| Spoken replies | assumed ${PRICES.spokenCharsPerCase} characters at ₹${PRICES.ttsInrPer10kChars}/10,000 | ${ttsInr.toFixed(2)} |
| **Total, full voice case** | | **₹${(llmInr + sttInr + ttsInr).toFixed(2)}** |
| Total, typed case | AI intake only | ₹${llmInr.toFixed(2)} |

Paid list prices (conservative; US$1 = ₹${PRICES.usdToInr}). On the free tiers used in the demo the cost is ₹0. Hosting is not included.
`
  : "";

const md = `# Cyber fraud intake: accuracy on ${fixture.cases.length} labelled stories

Generated by \`npm run eval:cyber\` on ${new Date().toISOString().slice(0, 10)} against ${BASE_URL}.
Stories: \`tests/fixtures/cyber-eval.json\` (synthetic, written for this test; languages: ${[...new Set(fixture.cases.map((c) => c.lang))].join(", ")}). "Today" is fixed at ${fixture.today}.

| Field | Live, stories the AI handled (${live.filter((s) => s.aiUsed).length}) | Live, all stories (${live.length}) | Regex only, no AI (${offline.length}) |
|---|---|---|---|
${EVAL_FIELDS.map((f) => `| ${LABEL[f]} | ${pct(A.perField[f])} | ${pct(L.perField[f])} | ${pct(O.perField[f])} |`).join("\n")}
| **All fields** | **${pct(A.overall)}** | **${pct(L.overall)}** | ${pct(O.overall)} |
| **Invented identifiers** (phone / UPI / UTR not in the story) | **${A.inventedCount}** | **${L.inventedCount}** | ${O.inventedCount} |

- AI was used for ${aiCases}/${live.length} stories; the rest fell back to the regex extractor (usually a provider rate limit). Providers: ${Object.entries(providers).map(([k, v]) => `${k} ×${v}`).join(", ")}.
- Median time per story: ${(median / 1000).toFixed(1)} s.
- A field counts as correct only on an exact match. Fields a story does not mention are not scored.

${costSection}
## Misses

${live.filter((s) => EVAL_FIELDS.some((f) => s.fields[f] === false) || s.invented.length).map((s) => `- \`${s.id}\`: ${EVAL_FIELDS.filter((f) => s.fields[f] === false).join(", ") || "-"}${s.invented.length ? `; invented: ${s.invented.join(", ")}` : ""}`).join("\n") || "None."}
`;
fs.writeFileSync(path.join(root, "docs/cyber-eval-results.md"), md);
if (usages.length) console.log(`Cost per case: AI ₹${llmInr.toFixed(2)}, full voice ₹${(llmInr + sttInr + ttsInr).toFixed(2)}`);
console.log(`\nAI-handled: ${pct(A.overall)} (${aiCases}/${live.length} stories). Live: ${pct(L.overall)}, invented ${L.inventedCount}. Regex only: ${pct(O.overall)}. Wrote docs/cyber-eval-results.md`);
