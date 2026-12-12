import test from "node:test";
import assert from "node:assert/strict";
import { hasCustodySignal } from "../src/lib/custody";
import { selectRelevantLawFiles } from "../src/lib/laws";
import { pickToolGroups } from "../src/lib/ecourts-agent";

test("custody: detected in all five languages", () => {
  const positives = [
    "The police took our son two days ago and we don't know where he is",
    "My husband was arrested last night",
    "police picked him up from the market",
    "पुलिस मेरे बेटे को ले गई, कुछ बता नहीं रहे",
    "मेरे पति को गिरफ्तार कर लिया",
    "पोलिसांनी माझ्या मुलाला नेले",
    "என் மகனை போலீஸ் அழைத்து சென்றது",
    "என் கணவரை கைது செய்தார்கள்",
    "পুলিশ আমার ছেলেকে নিয়ে গেছে",
    "আমার স্বামীকে গ্রেফতার করেছে",
  ];
  for (const q of positives) assert.equal(hasCustodySignal(q), true, q);
});

test("custody: not triggered by other police or law questions", () => {
  const negatives = [
    "Police refused to register my FIR",
    "How do I file an RTI application?",
    "My landlord keeps my deposit",
    "Is section 318 of BNS bailable?",
    "hello",
  ];
  for (const q of negatives) assert.equal(hasCustodySignal(q), false, q);
});

test("custody: the arrest and custody summary is chosen first", () => {
  const files = selectRelevantLawFiles("The police took my son yesterday and won't tell us where he is");
  assert.equal(files[0]?.fileName, "arrest_custody_rights.txt");
  assert.equal(selectRelevantLawFiles("पुलिस मेरे बेटे को ले गई")[0]?.fileName, "arrest_custody_rights.txt");
  // The FIR question still gets the FIR summary.
  assert.equal(selectRelevantLawFiles("Police refused to register my FIR", "police_fir")[0]?.fileName, "fir_process_bnss.txt");
});

test("custody: an FIR number in the follow-up opens the FIR tools", () => {
  assert.ok(pickToolGroups("It is FIR 123 of 2026 at Anna Nagar station").includes("fir"));
});
