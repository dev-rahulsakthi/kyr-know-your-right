import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const SECRET_PATTERNS = [
  /gsk_[A-Za-z0-9_-]{8,}/,
  /AIza[A-Za-z0-9_-]{8,}/,
  /AQ\.[A-Za-z0-9_-]{8,}/,
  /sk_[A-Za-z0-9_-]{10,}/,
  /eci_live_[A-Za-z0-9_-]{10,}/,
  /\b[A-Z0-9_]*(?:KEY|TOKEN|SECRET)[A-Z0-9_]*\s*[:=]\s*(?!process\.env\.)["']?[A-Za-z0-9_.-]{32,}["']?/i,
];

export function findSecretLines(content) {
  const lines = content.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    if (SECRET_PATTERNS.some((re) => re.test(lines[i]))) {
      hits.push(i + 1);
    }
  }
  return hits;
}

function getTargetFiles() {
  const tracked = execSync("git ls-files", { encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
  const untracked = execSync("git ls-files --others --exclude-standard", {
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);

  const combined = new Set([...tracked, ...untracked]);
  return [...combined].filter((rel) => {
    const norm = rel.replace(/\\/g, "/");
    if (norm === ".env" || norm.endsWith("/.env")) return false;
    if (norm.startsWith("node_modules/") || norm.startsWith(".next/")) return false;
    if (norm.startsWith("tests/")) return false;
    return true;
  });
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isCli) {
  const findings = [];
  for (const rel of getTargetFiles()) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
    const content = fs.readFileSync(full, "utf8");
    for (const lineNum of findSecretLines(content)) {
      findings.push(`${rel}:${lineNum}`);
    }
  }

  if (findings.length > 0) {
    console.error(`Secret-like pattern(s) found (${findings.length}):`);
    for (const loc of findings) {
      console.error(`  ${loc}`);
    }
    process.exit(1);
  }

  console.log("secrets:check passed — 0 secret-like patterns found.");
}
