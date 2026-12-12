import { hasCustodySignal } from "./custody";
import fs from "fs";
import path from "path";
import { TopicId } from "./types";

export interface LawFileMeta {
  fileName: string;
  title: string;
  sourceUrl: string;
  lastVerified: string;
  reviewStatus: string;
  tags: string[];
  body: string;
}

let cachedNalsaContext: string | null = null;
let cachedAllLawsContext: string | null = null;
let cachedParsedLaws: LawFileMeta[] | null = null;

export function parseLawFileContent(
  fileName: string,
  rawContent: string
): LawFileMeta {
  const lines = rawContent.split(/\r?\n/);
  let title = fileName.replace(/\.txt$/i, "").replace(/_/g, " ");
  let sourceUrl = "";
  let lastVerified = "";
  let reviewStatus = "draft_unreviewed";
  let tags: string[] = [];
  let bodyStartIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      bodyStartIdx = i + 1;
      break;
    }
    const m = /^([A-Za-z-]+):\s*(.+)$/.exec(line);
    if (!m) {
      bodyStartIdx = i;
      break;
    }
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "title") title = val;
    else if (key === "source-url") sourceUrl = val;
    else if (key === "last-verified") lastVerified = val;
    else if (key === "review-status") reviewStatus = val;
    else if (key === "tags") {
      tags = val
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    }
    bodyStartIdx = i + 1;
  }

  const body = lines.slice(bodyStartIdx).join("\n").trim();
  return {
    fileName,
    title,
    sourceUrl,
    lastVerified,
    reviewStatus,
    tags,
    body: body || rawContent.trim(),
  };
}

export function loadAllParsedLawFiles(): LawFileMeta[] {
  if (cachedParsedLaws !== null) {
    return cachedParsedLaws;
  }
  const lawsDir = path.join(process.cwd(), "data", "laws");
  if (!fs.existsSync(lawsDir)) {
    return [];
  }
  const files = fs
    .readdirSync(lawsDir)
    .filter((f) => f.endsWith(".txt"))
    .sort();

  cachedParsedLaws = files.map((file) => {
    const raw = fs.readFileSync(path.join(lawsDir, file), "utf-8");
    return parseLawFileContent(file, raw);
  });
  return cachedParsedLaws;
}

export function selectRelevantLawFiles(
  question: string,
  topic?: TopicId | string
): LawFileMeta[] {
  const all = loadAllParsedLawFiles();
  const q = (question || "").toLowerCase();

  const scored = all
    .map((meta) => {
      let score = 0;
      for (const tag of meta.tags) {
        if (q.includes(tag)) score += 3;
      }
      if (q.includes("rti") && meta.fileName.includes("rti")) score += 5;
      if ((q.includes("1930") || q.includes("cyber")) && meta.fileName.includes("cyber")) score += 5;
      if ((q.includes("rent") || q.includes("evict") || q.includes("tenant") || q.includes("landlord")) && meta.fileName.includes("tenancy")) score += 5;
      if ((q.includes("gratuity") || q.includes("labour code")) && meta.fileName.includes("labour_codes")) score += 5;
      if ((q.includes("maintenance") || q.includes("alimony") || q.includes("144") || q.includes("125")) && meta.fileName.includes("maintenance")) score += 5;
      if (meta.fileName.includes("arrest_custody") && hasCustodySignal(question)) score += 8;
      if (topic === "labour" && (meta.fileName.includes("wages") || meta.fileName.includes("labour"))) score += 2;
      if (topic === "consumer" && meta.fileName.includes("consumer")) score += 3;
      if (topic === "police_fir" && meta.fileName.includes("fir")) score += 3;
      if (topic === "women_family" && (meta.fileName.includes("domestic") || meta.fileName.includes("maintenance"))) score += 2;
      if (topic === "property" && meta.fileName.includes("tenancy")) score += 3;
      return { meta, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    return scored.slice(0, 2).map((s) => s.meta);
  }
  return [];
}

/**
 * Loads NALSA & legal-aid process summaries from data/laws/.
 */
export function loadNalsaProcessContext(): string {
  if (cachedNalsaContext !== null) {
    return cachedNalsaContext;
  }

  const lawsDir = path.join(process.cwd(), "data", "laws");
  const processFiles = ["nalsa_free_legal_aid.txt", "fir_process_bnss.txt"];
  const sections: string[] = [];

  for (const file of processFiles) {
    const filePath = path.join(lawsDir, file);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8").trim();
      sections.push(`=== ${file} ===\n${content}`);
    }
  }

  cachedNalsaContext = sections.join("\n\n");
  return cachedNalsaContext;
}

/**
 * Loads all plain-language law summaries from data/laws/*.txt as a fallback
 * when ECOURTS_API_KEY is missing or the eCourtsIndia Law API fails.
 */
export function loadLawsContextFallback(): string {
  if (cachedAllLawsContext !== null) {
    return cachedAllLawsContext;
  }

  const lawsDir = path.join(process.cwd(), "data", "laws");
  if (!fs.existsSync(lawsDir)) {
    return "";
  }

  const files = fs
    .readdirSync(lawsDir)
    .filter((f) => f.endsWith(".txt"))
    .sort();

  const sections = files.map((file) => {
    const content = fs.readFileSync(path.join(lawsDir, file), "utf-8").trim();
    return `=== ${file} ===\n${content}`;
  });

  cachedAllLawsContext = sections.join("\n\n");
  return cachedAllLawsContext;
}
