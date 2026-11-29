import fs from "fs";
import path from "path";

let cachedNalsaContext: string | null = null;
let cachedAllLawsContext: string | null = null;

/**
 * Loads NALSA & legal-aid process summaries from data/laws/.
 * Always included since this process information is not available from the eCourtsIndia Law API.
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
