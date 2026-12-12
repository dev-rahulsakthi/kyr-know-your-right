/**
 * Parsing and ranking for the eCourtsIndia Acts & Sections API.
 *
 * Real response shapes (checked against the live API, Dec 2026):
 *   GET /api/partner/acts/search?q=…
 *     { data: { query, total, hits: [{ key, title, unit, number, heading, url }] } }
 *     unit "s"   → a section of an Act, key like "2005/22" (central) or "ka/2017/27" (state)
 *     unit "doc" → rules / notifications / SOPs, key like "sub/c5df6938"
 *   GET /api/partner/acts/{key}/sections/{number}
 *     { data: { act: { key, title, … }, section: { unit, number, heading, text } } }
 */

/** Fetch more than we need: many hits are rules or state Acts and get filtered out. */
export const SEARCH_FETCH_LIMIT = 25;

export interface SectionSearchHit {
  actKey: string;
  sectionNumber: string;
  actName: string;
  heading: string;
}

/** Central Acts only ("YYYY/N"); state Acts carry a prefix such as "ka/". */
const CENTRAL_ACT_KEY = /^\d{4}\/\d+$/;

/**
 * Repealed Acts that the search still returns next to their replacements.
 * CrPC 1973 → BNSS 2023, IPC 1860 → BNS 2023, Evidence Act 1872 → BSA 2023,
 * Consumer Protection Act 1986 → 2019.
 */
export const REPEALED_ACT_KEYS = new Set(["1974/2", "1860/45", "1872/1", "1986/68"]);

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
}

export function parseSectionSearchResponse(json: unknown): SectionSearchHit[] {
  if (!json || typeof json !== "object") return [];
  const root = json as Record<string, unknown>;
  const data = root.data;
  let items: unknown = undefined;
  if (Array.isArray(data)) items = data;
  else if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    items = d.hits ?? d.results ?? d.items;
  }
  items = items ?? root.hits ?? root.results;
  if (!Array.isArray(items)) return [];

  const seen = new Set<string>();
  const out: SectionSearchHit[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const unit = str(item.unit);
    if (unit && unit !== "s") continue; // rules, notifications, SOPs
    const actKey = str(item.key || item.actKey || item.act_key);
    const sectionNumber = str(
      item.number || item.sectionNumber || item.section_number || item.section
    );
    if (!actKey || !sectionNumber) continue;
    if (!CENTRAL_ACT_KEY.test(actKey) || REPEALED_ACT_KEYS.has(actKey)) continue;
    const id = `${actKey}#${sectionNumber}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      actKey,
      sectionNumber,
      actName: str(item.title || item.actName),
      heading: str(item.heading),
    });
  }
  return out;
}

const STOPWORDS = new Set(
  (
    "a an and are as at be been but by can could did do does for from get got has have how i if in into is it " +
    "its me my of on or our please should so tell than that the their them then there they this to under " +
    "us was we what when where which who why will with would you your about any know right rights legal law " +
    "act section help want need someone somebody"
  ).split(" ")
);

/**
 * Everyday abbreviations → the words statute headings actually use
 * (e.g. BNSS s.173 is headed "Information in cognizable cases", not "FIR").
 */
const ABBREVIATIONS: Record<string, string[]> = {
  fir: ["information", "cognizable"],
  rti: ["right", "information"],
  dv: ["domestic", "violence"],
  salary: ["wages"],
  pay: ["wages"],
  bail: ["bail"],
};

/** Words that only add noise to the keyword search. */
const NOISE = new Set(["file", "filing", "application", "apply", "complaint", "case", "what", "process"]);

/** Lowercase content words from the question (Latin script only; max 6). */
export function questionKeywords(question: string, max = 6): string[] {
  const words = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .flatMap((w) => ABBREVIATIONS[w] ?? (w.length >= 3 && !NOISE.has(w) ? [w] : []));
  return [...new Set(words)].slice(0, max);
}

function overlapScore(hit: SectionSearchHit, keywords: string[]): number {
  if (keywords.length === 0) return 0;
  const hay = `${hit.heading} ${hit.actName}`.toLowerCase();
  const overlap = keywords.reduce((n, k) => n + (hay.includes(k.slice(0, 5)) ? 1 : 0), 0);
  // One shared word is often coincidence ("cognizable" in an unrelated Act).
  return overlap >= Math.min(2, keywords.length) ? overlap : 0;
}

/**
 * Topic-phrase hits are trusted first (stable order); question hits are added
 * after them. Hits sharing words with the question move up, sections from the
 * same Act as the best hit stay together, and "Definitions" sections are pushed
 * down because they rarely answer a question.
 */
export function rankSectionHits(
  topicHits: SectionSearchHit[],
  questionHits: SectionSearchHit[],
  keywords: string[],
  limit = 3
): Array<{ actKey: string; sectionNumber: string }> {
  const scored: Array<{ hit: SectionSearchHit; score: number; order: number }> = [];
  const seen = new Set<string>();
  const add = (hits: SectionSearchHit[], base: number) => {
    for (const hit of hits) {
      const id = `${hit.actKey}#${hit.sectionNumber}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const definitions = /^definitions?$/i.test(hit.heading) ? -2 : 0;
      scored.push({
        hit,
        score: base + overlapScore(hit, keywords) * 2 + definitions,
        order: scored.length,
      });
    }
  };
  add(topicHits, 3);
  // Question-only hits must actually share words with the question.
  add(
    questionHits.filter((h) => overlapScore(h, keywords) > 0),
    0
  );
  const byScore = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    b.score - a.score || a.order - b.order;
  scored.sort(byScore);
  const leadAct = scored[0]?.hit.actKey;
  for (const item of scored) {
    if (item.hit.actKey === leadAct) item.score += 1;
  }
  return scored
    .sort(byScore)
    .slice(0, limit)
    .map(({ hit }) => ({ actKey: hit.actKey, sectionNumber: hit.sectionNumber }));
}

export interface ParsedSection {
  heading: string;
  text: string;
  actName: string | undefined;
  sourceUrl: string | undefined;
}

/** Handles { data: { act, section } } (live shape) and older flat shapes. */
export function parseSectionPayload(json: unknown): ParsedSection {
  const root = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const payload = (
    root.data && typeof root.data === "object" ? root.data : root
  ) as Record<string, unknown>;
  const section = (
    payload.section && typeof payload.section === "object" ? payload.section : payload
  ) as Record<string, unknown>;
  const act = (
    payload.act && typeof payload.act === "object" ? payload.act : {}
  ) as Record<string, unknown>;

  const heading = str(section.heading || section.title);
  const text = str(section.text || section.content || section.body);
  const actName =
    str(act.title || act.name) ||
    str(payload.actName || payload.actTitle || (typeof payload.act === "string" ? payload.act : "")) ||
    undefined;
  const sourceUrl = str(section.url || payload.url || payload.link || payload.sourceUrl) || undefined;
  return { heading, text, actName, sourceUrl };
}
