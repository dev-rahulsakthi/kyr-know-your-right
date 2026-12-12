/**
 * Off-script test of the assistant, the way people actually ask: 30
 * questions in five languages across case types, plus vague questions,
 * follow-ups and requests it must refuse. Sends each to /api/chat and checks
 * the tools it used and what the answer mentions.
 *
 *   node scripts/run-voice-eval.mjs [--url http://127.0.0.1:3001] [--limit N] [--only id1,id2] [--delay ms]
 *
 * Uses the real providers and eCourts credits (statute lookups cost a few
 * paise each); --delay spaces questions out for Groq's per-minute limit.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const baseUrl = opt("url", "http://127.0.0.1:3000").replace(/\/+$/, "");
const limit = Number(opt("limit", "0")) || Infinity;
const only = opt("only", "").split(",").filter(Boolean);
const delayMs = Number(opt("delay", "4000"));

const all = JSON.parse(fs.readFileSync(path.join(process.cwd(), "tests", "eval", "voice-questions.json"), "utf8"));
const questions = all.filter((q) => only.length === 0 || only.includes(q.id)).slice(0, limit);

const rows = [];
for (const [i, item] of questions.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, delayMs));
  const t0 = Date.now();
  let status = 0;
  let data = {};
  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: item.q, languageCode: item.lang, history: item.history ?? [] }),
    });
    status = res.status;
    data = await res.json();
  } catch (err) {
    data = { error: String(err) };
  }
  const seconds = (Date.now() - t0) / 1000;
  // Models often write "non‑bailable" with a non-breaking hyphen, and "can’t" with a curly apostrophe.
  const reply = String(data.reply ?? "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019\u02BC]/g, "'");
  const used = data.toolsUsed ?? [];
  const problems = [];
  if (status !== 200 || !reply) problems.push(`no answer (${status}${data.error ? `: ${String(data.error).slice(0, 60)}` : ""})`);
  if (data.isFallback) problems.push("local fallback (no AI)");
  if (item.tools && !item.tools.some((t) => used.includes(t))) problems.push(`expected one of ${item.tools.join("/")}`);
  if (item.noTools && used.length > 0) problems.push(`should not look anything up (used ${used.join(", ")})`);
  for (const t of item.notTools ?? []) if (used.includes(t)) problems.push(`must never call ${t}`);
  for (const pattern of item.mention ?? []) {
    if (!new RegExp(pattern, "i").test(reply)) problems.push(`answer lacks /${pattern}/`);
  }
  if (seconds > 12) problems.push(`slow (${seconds.toFixed(1)}s)`);
  rows.push({ id: item.id, ok: problems.length === 0, seconds, provider: data.provider ?? "-", used, problems, reply });
  console.log(`${problems.length === 0 ? "PASS" : "FAIL"}  ${item.id.padEnd(20)} ${seconds.toFixed(1).padStart(5)}s  ${String(data.provider ?? "-").padEnd(6)} ${used.join(",") || "-"}${problems.length ? `\n      ${problems.join("; ")}` : ""}`);
}

const passed = rows.filter((r) => r.ok).length;
const times = rows.map((r) => r.seconds).sort((a, b) => a - b);
const median = times.length ? times[Math.floor(times.length / 2)] : 0;
console.log(`\n${passed}/${rows.length} passed, median ${median.toFixed(1)}s, slowest ${(times.at(-1) ?? 0).toFixed(1)}s`);
const out = path.join(process.cwd(), "tests", "eval", "last-run.json");
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), baseUrl, passed, total: rows.length, rows }, null, 2));
console.log(`Answers saved to ${path.relative(process.cwd(), out)}`);
process.exitCode = passed === rows.length ? 0 : 1;
