import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const compiledPath = path.join(
  process.env.TEMP || "C:/Windows/Temp",
  "kyr-i18n-gen",
  "lib",
  "i18n",
  "index.js"
);
const { CATALOGS } = require(compiledPath);

function flatten(obj, prefix = "") {
  const out = [];
  if (!obj || typeof obj !== "object") return out;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => {
      if (typeof v === "string") out.push([`${prefix}[${i}]`, v]);
      else out.push(...flatten(v, `${prefix}[${i}]`));
    });
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const nk = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.push([nk, v]);
    else out.push(...flatten(v, nk));
  }
  return out;
}

function csvCell(s) {
  const str = String(s ?? "");
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const maps = {};
for (const c of ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"]) {
  maps[c] = new Map(flatten(CATALOGS[c]));
}

const rows = [
  [
    "key",
    "english",
    "hindi",
    "marathi",
    "tamil",
    "bengali",
    "notes",
    "status",
  ].join(","),
];

const legalRe =
  /^(topics|topicChips|records|results|caseCard|caseStatus|glossary|errors|chat\.yourRights|chat\.disclaimer|chat\.emergency|chat\.whereToGetHelp)/;

for (const [key, enVal] of maps["en-IN"]) {
  const notes = legalRe.test(key) ? "legal wording, needs human review" : "";
  rows.push(
    [
      key,
      enVal,
      maps["hi-IN"].get(key) || "",
      maps["mr-IN"].get(key) || "",
      maps["ta-IN"].get(key) || "",
      maps["bn-IN"].get(key) || "",
      notes,
      "draft",
    ]
      .map(csvCell)
      .join(",")
  );
}

fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/translation-review.csv", "\uFEFF" + rows.join("\n"), "utf8");
console.log(`Generated docs/translation-review.csv with ${rows.length - 1} keys.`);
