import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

function loadScorer() {
  const filePath = path.join(process.cwd(), "src", "lib", "accuracy-scorer.ts");
  const source = fs.readFileSync(filePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  const fn = new vm.Script(
    `(function(exports, module) {\n${transpiled}\n})`
  ).runInThisContext();
  fn(mod.exports, mod);
  return mod.exports;
}

function parseArgs(argv) {
  let limit = Infinity;
  let lang = "";
  let baseUrl = "http://localhost:3000";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--limit" && argv[i + 1]) {
      limit = Math.max(1, Number(argv[++i]) || Infinity);
    } else if (argv[i] === "--lang" && argv[i + 1]) {
      lang = argv[++i];
    } else if (argv[i] === "--url" && argv[i + 1]) {
      baseUrl = argv[++i];
    }
  }
  return { limit, lang, baseUrl: baseUrl.replace(/\/+$/, "") };
}

async function main() {
  const { limit, lang, baseUrl } = parseArgs(process.argv.slice(2));
  const { scoreAccuracyAnswer, getAccuracyScoreLabel } = loadScorer();
  const questionsPath = path.join(process.cwd(), "tests", "accuracy", "questions.json");
  let questions = JSON.parse(fs.readFileSync(questionsPath, "utf8"));
  if (lang) {
    questions = questions.filter((q) => q.language === lang);
  }
  questions = questions.slice(0, limit);

  console.warn(
    `WARNING: Running accuracy evaluation against ${baseUrl}/api/chat (${questions.length} questions, max 1 req/sec). This uses configured AI/API provider credits.`
  );

  const results = [];
  let passedCount = 0;

  for (const q of questions) {
    const start = Date.now();
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: q.question,
          languageCode: q.language,
          topic: q.expectedTopic,
        }),
      });
      const data = await res.json();
      const reply = data.reply || "";
      const score = scoreAccuracyAnswer(q, reply);
      if (score.passed) passedCount++;
      console.log(`${score.passed ? "PASS" : "FAIL"}  ${q.id} (${q.language}): ${score.reason}`);
      results.push({ id: q.id, language: q.language, score, reply });
    } catch (err) {
      console.log(`FAIL  ${q.id} (${q.language}): request error`);
      results.push({
        id: q.id,
        language: q.language,
        score: { id: q.id, passed: false, reason: "request error" },
        error: err instanceof Error ? err.message : "unknown",
      });
    }

    const elapsed = Date.now() - start;
    if (elapsed < 1000) {
      await new Promise((r) => setTimeout(r, 1000 - elapsed));
    }
  }

  const label = getAccuracyScoreLabel(questions);
  console.log(`\nTotal: ${passedCount} / ${questions.length} (${label})`);

  const outDir = path.join(process.cwd(), "tests", "accuracy", "results");
  fs.mkdirSync(outDir, { recursive: true });
  const dateStr = new Date().toISOString().slice(0, 10);
  const outPath = path.join(outDir, `${dateStr}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify({ label, passed: passedCount, total: questions.length, results }, null, 2)
  );
  console.log(`Saved raw results to ${outPath}`);
}

main();
