import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

function loadCostsModule() {
  const filePath = path.join(process.cwd(), "src", "lib", "costs.ts");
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

export function findMissingPrices(prices) {
  const missing = [];
  const check = (key, val) => {
    if (val === null || val === undefined || typeof val !== "number" || !Number.isFinite(val)) {
      missing.push(key);
    }
  };

  check("sarvamSttPerMinute", prices?.sarvamSttPerMinute);
  check("sarvamTtsPer10kChars", prices?.sarvamTtsPer10kChars);
  for (const p of ["groq", "gemini", "anthropic"]) {
    check(`aiInputPer1MTokens.${p}`, prices?.aiInputPer1MTokens?.[p]);
    check(`aiOutputPer1MTokens.${p}`, prices?.aiOutputPer1MTokens?.[p]);
  }
  check("ecourtsCaseDetailPerCall", prices?.ecourtsCaseDetailPerCall);
  check("ecourtsSearchPerPage", prices?.ecourtsSearchPerPage);
  check("ecourtsSectionPerCall", prices?.ecourtsSectionPerCall);
  return missing;
}

function main() {
  const { COST_UNIT_PRICES, COST_ASSUMPTIONS } = loadCostsModule();
  const missing = findMissingPrices(COST_UNIT_PRICES);

  if (missing.length > 0) {
    console.error(
      "Cannot estimate cost: the following unit prices in src/lib/costs.ts are null (fill by hand):"
    );
    for (const field of missing) {
      console.error(`- ${field}`);
    }
    process.exit(2);
  }

  const sttCost =
    (COST_ASSUMPTIONS.voiceQuestionSeconds / 60) *
    COST_UNIT_PRICES.sarvamSttPerMinute;
  const ttsCost =
    (COST_ASSUMPTIONS.replyChars / 10_000) *
    COST_UNIT_PRICES.sarvamTtsPer10kChars;
  const sectionCost =
    COST_ASSUMPTIONS.sectionsPerQuestionCap *
    COST_UNIT_PRICES.ecourtsSectionPerCall;

  for (const provider of ["groq", "gemini", "anthropic"]) {
    const llmCost =
      (COST_ASSUMPTIONS.inputTokensPerQuestion / 1_000_000) *
        COST_UNIT_PRICES.aiInputPer1MTokens[provider] +
      (COST_ASSUMPTIONS.outputTokensPerReply / 1_000_000) *
        COST_UNIT_PRICES.aiOutputPer1MTokens[provider];

    const simpleQuestion = sttCost + ttsCost + llmCost + sectionCost;
    const withCaseLookup =
      simpleQuestion + COST_UNIT_PRICES.ecourtsCaseDetailPerCall;
    const nameSearch =
      COST_ASSUMPTIONS.typicalSearchPages *
      COST_UNIT_PRICES.ecourtsSearchPerPage;

    console.log(`\nProvider: ${provider}`);
    console.log(`  1. Simple legal question: ${simpleQuestion.toFixed(6)}`);
    console.log(`  2. Question with case lookup: ${withCaseLookup.toFixed(6)}`);
    console.log(`  3. Name search (${COST_ASSUMPTIONS.typicalSearchPages} pages): ${nameSearch.toFixed(6)}`);
  }
}

main();
