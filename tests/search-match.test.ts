import assert from "node:assert/strict";
import test from "node:test";
import {
  filterAndRankOptions,
  normalizeSearchText,
  type DropdownOption,
} from "../src/lib/search-match";

test("normalizeSearchText folds Latin accents, keeps Pondicherry vs Puducherry distinct, and handles Indic NFC/ZWJ", () => {
  assert.equal(normalizeSearchText("Café"), "cafe");
  assert.notEqual(
    normalizeSearchText("Pondicherry"),
    normalizeSearchText("Puducherry")
  );
  assert.equal(normalizeSearchText("महाराष्ट्र\u200d"), "महाराष्ट्र");
  assert.equal(normalizeSearchText("தமிழ்\u200cநாடு"), "தமிழ்நாடு");
  assert.equal(normalizeSearchText("কলকাতা"), "কলকাতা");
});

test("filterAndRankOptions ranks exact > starts-with > word-starts-with > contains", () => {
  const opts: DropdownOption[] = [
    { value: "1", label: "New Delhi" },
    { value: "2", label: "Delhi" },
    { value: "3", label: "Delhi Cantonment" },
    { value: "4", label: "Old Delhi Area" },
    { value: "5", label: "Mumbai" },
  ];

  const ranked = filterAndRankOptions(opts, "delhi");
  assert.deepEqual(
    ranked.map((r) => r.option.value),
    ["2", "3", "1", "4"]
  );
  assert.equal(ranked[0].rank, 0);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 2);
});

test("filterAndRankOptions handles empty query, whitespace, and Indic partial words", () => {
  const opts: DropdownOption[] = [
    { value: "mh", label: "महाराष्ट्र" },
    { value: "tn", label: "தமிழ்நாடு" },
    { value: "wb", label: "পশ্চিমবঙ্গ" },
  ];

  assert.equal(filterAndRankOptions(opts, "   ").length, 3);
  assert.equal(filterAndRankOptions(opts, "महा")[0].option.value, "mh");
  assert.equal(filterAndRankOptions(opts, "தமிழ்")[0].option.value, "tn");
  assert.equal(filterAndRankOptions(opts, "পশ্চিম")[0].option.value, "wb");
});

test("filterAndRankOptions filters 1,000 options in under 20 ms", () => {
  const large: DropdownOption[] = Array.from({ length: 1000 }, (_, i) => ({
    value: String(i),
    label: `District ${i} Region ${i % 17}`,
  }));

  const t0 = performance.now();
  const res = filterAndRankOptions(large, "Region 12");
  const elapsedMs = performance.now() - t0;
  assert.ok(res.length > 0);
  assert.ok(elapsedMs < 20, `Expected <20ms, got ${elapsedMs.toFixed(2)}ms`);
});
