import assert from "node:assert/strict";
import test from "node:test";
import {
  parseSectionPayload,
  parseSectionSearchResponse,
  questionKeywords,
  rankSectionHits,
} from "../src/lib/law-search";

// Shapes copied from the live eCourtsIndia API (Dec 2026)
const SEARCH_RESPONSE = {
  data: {
    query: "information in cognizable cases police officer",
    total: 81,
    hits: [
      { key: "sub/a29410ad", title: "SOP for investigating officers", unit: "doc", number: "1", heading: "SOP", url: "x" },
      { key: "2023/46", title: "The Bharatiya Nagarik Suraksha Sanhita, 2023", unit: "s", number: "193", heading: "Report of police officer on completion of investigation" },
      { key: "2023/46", title: "The Bharatiya Nagarik Suraksha Sanhita, 2023", unit: "s", number: "173", heading: "Information in cognizable cases" },
      { key: "1974/2", title: "THE CODE OF CRIMINAL PROCEDURE, 1973", unit: "s", number: "154", heading: "Information in cognizable cases" },
      { key: "ka/2017/27", title: "Karnataka GST Act", unit: "s", number: "52", heading: "Collection of tax at source" },
      { key: "2023/46", title: "The Bharatiya Nagarik Suraksha Sanhita, 2023", unit: "s", number: "173", heading: "Information in cognizable cases" },
      { key: "1936/4", title: "The Payment of Wages Act, 1936", unit: "s", number: "15", heading: null },
    ],
  },
};

test("search parsing keeps only central, in-force Act sections", () => {
  const hits = parseSectionSearchResponse(SEARCH_RESPONSE);
  assert.deepEqual(
    hits.map((h) => `${h.actKey}#${h.sectionNumber}`),
    ["2023/46#193", "2023/46#173", "1936/4#15"],
    "drops rules (sub/), state Acts (ka/), repealed CrPC, and duplicates"
  );
  assert.equal(hits[2].heading, "", "null heading becomes empty string");
  assert.equal(hits[0].actName, "The Bharatiya Nagarik Suraksha Sanhita, 2023");
});

test("search parsing tolerates older or empty shapes", () => {
  assert.deepEqual(parseSectionSearchResponse({ data: [] }), []);
  assert.deepEqual(parseSectionSearchResponse(null), []);
  assert.equal(
    parseSectionSearchResponse({ data: [{ actKey: "2005/22", sectionNumber: "6" }] }).length,
    1
  );
});

test("section payload parsing reads the nested act/section shape", () => {
  const parsed = parseSectionPayload({
    data: {
      act: { key: "2005/22", title: "The Right to Information Act, 2005" },
      section: { unit: "s", number: "6", heading: "Request for obtaining information", text: "(1) A person, who desires..." },
    },
  });
  assert.equal(parsed.heading, "Request for obtaining information");
  assert.equal(parsed.actName, "The Right to Information Act, 2005");
  assert.match(parsed.text, /^\(1\) A person/);
  const flat = parseSectionPayload({ heading: "H", text: "T", actName: "A" });
  assert.deepEqual([flat.heading, flat.text, flat.actName], ["H", "T", "A"]);
});

test("question keywords drop filler words", () => {
  assert.deepEqual(questionKeywords("How do I file an FIR under BNSS section 173?"), [
    "information",
    "cognizable",
    "bnss",
  ]);
  assert.deepEqual(questionKeywords("How do I file an RTI application?"), ["right", "information"]);
  assert.deepEqual(questionKeywords("मेरा वेतन नहीं मिला"), [], "non-Latin text yields no keywords");
});

test("ranking trusts topic hits, lifts matching headings, demotes Definitions", () => {
  const topic = parseSectionSearchResponse(SEARCH_RESPONSE).slice(0, 2);
  const question = [
    { actKey: "2019/35", sectionNumber: "2", actName: "Consumer Protection Act", heading: "Definitions" },
    { actKey: "2023/46", sectionNumber: "35", actName: "BNSS", heading: "When police may arrest without warrant" },
  ];
  const ranked = rankSectionHits(topic, question, ["information", "cognizable"], 3);
  assert.deepEqual(
    ranked.map((r) => `${r.actKey}#${r.sectionNumber}`),
    ["2023/46#173", "2023/46#193"],
    "question-only hits that share no words with the question are dropped"
  );
});

test("ranking ignores a single coincidental word and keeps the lead Act together", () => {
  const bnss = "The Bharatiya Nagarik Suraksha Sanhita, 2023";
  const topic = [
    { actKey: "2023/46", sectionNumber: "193", actName: bnss, heading: "Report of police officer on completion of investigation" },
    { actKey: "1956/104", sectionNumber: "14", actName: "The Immoral Traffic (Prevention) Act, 1956", heading: "Offences to be cognizable" },
    { actKey: "2023/46", sectionNumber: "173", actName: bnss, heading: "Information in cognizable cases" },
    { actKey: "2023/46", sectionNumber: "174", actName: bnss, heading: "Information as to non-cognizable cases and investigation of such cases" },
  ];
  const ranked = rankSectionHits(topic, [], ["information", "cognizable"], 3);
  assert.deepEqual(
    ranked.map((r) => `${r.actKey}#${r.sectionNumber}`),
    ["2023/46#173", "2023/46#174", "2023/46#193"]
  );
});
