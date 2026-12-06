import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");

const USER_VISIBLE_PROPS = new Set([
  "placeholder",
  "aria-label",
  "title",
  "alt",
  "label",
  "helperText",
  "message",
]);

// Fixed proper names, brand names, and non-translatable symbols
const ALLOWLIST = new Set([
  "KYR",
  "Kural Labs",
  "NALSA",
  "NALSA 15100",
  "CNR",
  "FIR",
  "eCourts",
  "eCourtsIndia",
  "Sarvam",
  "Gemini",
  "Hey Kural",
  "WhatsApp",
  "India Code",
  "CSV",
  "112",
  "181",
  "1098",
  "15100",
  "1915",
  "1930",
  "vs",
  "·",
  "—",
  "/",
  "*",
]);

const SKIP_FILES = new Set([
  path.normalize("src/lib/i18n.ts"),
  path.normalize("src/lib/records-i18n.ts"),
  path.normalize("src/lib/topic-chips.ts"),
  path.normalize("src/lib/legal-glossary.ts"),
  path.normalize("src/lib/demo-responses.ts"),
]);

function walk(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "api" || entry.name === "i18n") continue;
      out = out.concat(walk(full));
    } else if (/\.(tsx|ts)$/.test(entry.name)) {
      const rel = path.normalize(path.relative(ROOT, full));
      if (!SKIP_FILES.has(rel)) out.push(full);
    }
  }
  return out;
}

const SKIP_LINE_PATTERNS = [
  /showDebugOverlay/,
  /Hands-free debug overlay/,
  /Loading KYR\.\.\./,
];

function isAllowedText(text, lineText) {
  if (SKIP_LINE_PATTERNS.some((re) => re.test(lineText))) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (ALLOWLIST.has(trimmed)) return true;
  // Ignore punctuation/numbers/units only (e.g. "404", "·", "—", "KB)")
  if (/^KB\)$/.test(trimmed)) return true;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return true;
  return false;
}

const findings = [];

for (const file of walk(SRC_DIR)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const code = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(
    file,
    code,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );

  const lines = code.split(/\r?\n/);
  function visit(node) {
    if (ts.isJsxText(node)) {
      const text = node.getText(sf).replace(/\s+/g, " ").trim();
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      const lineText = lines[line] || "";
      if (!isAllowedText(text, lineText) && !/debug/i.test(lines.slice(Math.max(0, line - 12), line + 1).join(" "))) {
        findings.push({ file: rel, line: line + 1, kind: "JSXText", text });
      }
    } else if (ts.isJsxAttribute(node)) {
      const propName = node.name.getText(sf);
      if (
        USER_VISIBLE_PROPS.has(propName) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer)
      ) {
        const text = node.initializer.text.trim();
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        const lineText = lines[line] || "";
        if (!isAllowedText(text, lineText)) {
          findings.push({
            file: rel,
            line: line + 1,
            kind: `prop:${propName}`,
            text,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
}

if (findings.length > 0) {
  console.error(`Found ${findings.length} hardcoded UI string(s):`);
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line} [${f.kind}] "${f.text}"`);
  }
  process.exit(1);
}

console.log("i18n:check passed — 0 hardcoded UI strings found.");
