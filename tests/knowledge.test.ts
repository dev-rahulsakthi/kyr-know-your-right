import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  loadAllParsedLawFiles,
  parseLawFileContent,
  selectRelevantLawFiles,
} from "../src/lib/laws";

test("every data/laws/*.txt file has Title, Source-URL, Last-Verified, and Review-Status headers", () => {
  const files = loadAllParsedLawFiles();
  assert.ok(files.length >= 10);

  for (const meta of files) {
    assert.ok(meta.title.length > 0, `Missing Title in ${meta.fileName}`);
    assert.ok(
      /^https:\/\//.test(meta.sourceUrl),
      `Missing https Source-URL in ${meta.fileName}`
    );
    assert.ok(
      /^\d{4}-\d{2}-\d{2}$/.test(meta.lastVerified),
      `Missing YYYY-MM-DD Last-Verified in ${meta.fileName}`
    );
    assert.equal(meta.reviewStatus, "draft_unreviewed");
    assert.ok(meta.body.length > 50, `Empty body in ${meta.fileName}`);

    const rawBytes = fs.statSync(
      path.join(process.cwd(), "data", "laws", meta.fileName)
    ).size;
    assert.ok(
      rawBytes <= 2500,
      `Law file ${meta.fileName} is ${rawBytes} bytes (expected <= ~2 KB)`
    );
  }
});

test("parseLawFileContent extracts headers cleanly", () => {
  const parsed = parseLawFileContent(
    "sample.txt",
    "Title: Sample Act\nSource-URL: https://www.indiacode.nic.in\nLast-Verified: 2026-12-06\nReview-Status: draft_unreviewed\nTags: sample, act\n\nPlain body text."
  );
  assert.equal(parsed.title, "Sample Act");
  assert.equal(parsed.sourceUrl, "https://www.indiacode.nic.in");
  assert.equal(parsed.lastVerified, "2026-12-06");
  assert.deepEqual(parsed.tags, ["sample", "act"]);
  assert.equal(parsed.body, "Plain body text.");
});

test("selectRelevantLawFiles returns expected file for 10 sample questions", () => {
  const cases: Array<[string, string | undefined, string]> = [
    ["My landlord is threatening eviction and keeping my deposit", "property", "tenancy_eviction_basics.txt"],
    ["How is gratuity calculated under the labour codes?", "labour", "labour_codes_gratuity.txt"],
    ["How do I file an RTI application and what is the fee?", "general", "rti_act_2005.txt"],
    ["Someone stole money from my UPI account, how do I call 1930?", "general", "cyber_fraud_1930.txt"],
    ["Can I claim maintenance under BNSS 144?", "women_family", "maintenance_bnss_144.txt"],
    ["My employer has not paid my salary for 3 months", "labour", "payment_of_wages_act.txt"],
    ["Seller refused to refund a defective laptop", "consumer", "consumer_protection_act_2019.txt"],
    ["Police refused to register my FIR", "police_fir", "fir_process_bnss.txt"],
    ["Where can I get help for domestic violence?", "women_family", "domestic_violence_act_2005.txt"],
    ["How do I get a free lawyer from NALSA 15100?", "general", "nalsa_free_legal_aid.txt"],
  ];

  for (const [question, topic, expectedFile] of cases) {
    const matched = selectRelevantLawFiles(question, topic);
    assert.ok(
      matched.some((m) => m.fileName === expectedFile),
      `Expected ${expectedFile} for "${question}", got ${matched.map((m) => m.fileName).join(", ")}`
    );
  }
});

test("source line in page.tsx renders only when usedLocalLaw is present and not demo", () => {
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/page.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /msg\.usedLocalLaw && !msg\.isDemo/);
  assert.match(pageSrc, /chat\.localLawSource/);
});
