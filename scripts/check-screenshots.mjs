#!/usr/bin/env node
/**
 * Runs the fictional sample screenshots in tests/fixtures/screenshots through
 * the live app: screenshot → copied text → intake draft. Checks the details
 * land in the right fields, the balance is never copied, and nothing is
 * invented. Needs a vision-capable key (GEMINI_API_KEY or ANTHROPIC_API_KEY).
 *
 *   npm start            # in another terminal
 *   npm run check:screenshots
 */
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const dir = path.join(process.cwd(), "tests/fixtures/screenshots");
const digits = (s) => String(s).replace(/\D/g, "");

const CASES = [
  {
    file: "bank-sms.png",
    expect: { utr: "412345678901", upi: "fraudster99@okaxis", amount: 25000 },
    forbidden: ["12,345.67", "12345.67"], // available balance
  },
  {
    file: "upi-receipt.png",
    expect: { utr: "334455667788", upi: "armyseller@oksbi", amount: 12499 },
    forbidden: [],
  },
  {
    file: "scam-chat.png",
    expect: { upi: "safe.delete@paytm", phone: "7012345678", amount: 5000 },
    forbidden: [],
  },
];

const post = async (body) => {
  const res = await fetch(`${BASE_URL}/api/cyber`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};

let failures = 0;
for (const c of CASES) {
  const imageBase64 = fs.readFileSync(path.join(dir, c.file)).toString("base64");
  const shot = await post({ action: "screenshot", imageBase64, mimeType: "image/png", languageCode: "en-IN" });
  if (!shot.data.text) {
    console.log(`${c.file.padEnd(16)} NOT READ (${shot.data.reason || shot.data.error || shot.status})`);
    if (shot.data.reason === "AI_UNAVAILABLE") {
      console.log("  → No working Gemini or Anthropic key. Add one to .env.local and restart.");
    }
    failures++;
    continue;
  }
  const leaked = c.forbidden.filter((f) => shot.data.text.includes(f));
  const intake = await post({ action: "intake", description: `From screenshot:\n${shot.data.text}`, languageCode: "en-IN" });
  const d = intake.data.draft;
  const checks = [];
  if (c.expect.utr) checks.push(["UTR", d.transactions.some((t) => digits(t.reference) === c.expect.utr)]);
  if (c.expect.upi) {
    const upis = [...d.suspect.upiIds, ...d.transactions.map((t) => t.toAccount)].map((u) => u.toLowerCase());
    checks.push(["UPI id", upis.includes(c.expect.upi)]);
  }
  if (c.expect.phone) checks.push(["phone", d.suspect.phones.some((p) => digits(p).endsWith(c.expect.phone))]);
  if (c.expect.amount) checks.push(["amount", d.totalAmount === c.expect.amount]);
  checks.push(["balance not copied", leaked.length === 0]);
  const failed = checks.filter(([, ok]) => !ok).map(([n]) => n);
  if (failed.length) failures++;
  console.log(`${c.file.padEnd(16)} ${failed.length ? "FAIL: " + failed.join(", ") : "all correct"}`);
  console.log(`  copied text: ${shot.data.text.replace(/\n/g, " | ").slice(0, 160)}`);
}
console.log(failures ? `\n${failures} of ${CASES.length} screenshots failed.` : `\nAll ${CASES.length} screenshots passed.`);
process.exitCode = failures ? 1 : 0;
