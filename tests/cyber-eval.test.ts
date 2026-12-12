import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { extractHeuristicDraft } from "../src/lib/cyber-fraud";
import { EVAL_FIELDS, scoreDraft, tally, type EvalCase } from "../src/lib/cyber-eval";

const fixture = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "tests/fixtures/cyber-eval.json"), "utf8")
) as { cases: EvalCase[] };

const scores = fixture.cases.map((c) => scoreDraft(c, extractHeuristicDraft(c.text)));
const result = tally(scores);

test("eval set: 20 labelled stories in 5 languages", () => {
  assert.equal(fixture.cases.length, 20);
  assert.equal(new Set(fixture.cases.map((c) => c.lang)).size, 5);
});

test("offline extractor (no AI) never invents an identifier", () => {
  const bad = scores.filter((s) => s.invented.length > 0);
  assert.deepEqual(bad, []);
});

test("offline extractor (no AI) finds identifiers reliably", () => {
  for (const f of EVAL_FIELDS) {
    const { correct, checked } = result.perField[f];
    console.log(`  offline ${f.padEnd(9)} ${correct}/${checked}`);
  }
  const misses = scores
    .map((s) => ({ id: s.id, wrong: EVAL_FIELDS.filter((f) => s.fields[f] === false) }))
    .filter((m) => m.wrong.length);
  console.log("  misses:", JSON.stringify(misses));
  for (const f of ["utr", "upi", "phone"] as const) {
    const { correct, checked } = result.perField[f];
    assert.ok(correct / checked >= 0.9, `${f}: ${correct}/${checked}`);
  }
});
