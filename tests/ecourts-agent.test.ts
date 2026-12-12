import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_ECOURTS_TOOLS,
  isEcourtsAgentEnabled,
  needsEcourtsTools,
  openEcourtsTools,
  pickToolGroups,
} from "../src/lib/ecourts-agent";

test("ecourts agent: only court and law questions open the tools", () => {
  assert.equal(needsEcourtsTools("What is happening in MHPU010012342023?"), true);
  assert.equal(needsEcourtsTools("Is section 318 of BNS bailable?"), true);
  assert.equal(needsEcourtsTools("What is IPC 420 under BNS?"), true);
  assert.equal(needsEcourtsTools("धारा 318 क्या है?"), true);
  assert.equal(needsEcourtsTools("hello"), false);
  assert.equal(needsEcourtsTools("My landlord keeps my deposit"), false);
});

test("ecourts agent: electoral roll, paid purchases and the account's legal checks are never offered", () => {
  const banned = ["search_electoral_roll", "lookup_epic", "get_electoral_capabilities", "submit_legal_check", "get_legal_check", "list_legal_checks", "get_fir_pdf", "buy_credits"];
  for (const name of banned) {
    assert.equal(ALLOWED_ECOURTS_TOOLS.includes(name), false, name);
  }
  assert.equal(ALLOWED_ECOURTS_TOOLS.length, 37);
});

test("ecourts agent: each question gets only the tool groups it needs", () => {
  assert.deepEqual(pickToolGroups("What is happening in MHPU010012342023?"), ["case"]);
  assert.deepEqual(pickToolGroups("Is section 318 of BNS bailable?"), ["statute"]);
  assert.deepEqual(pickToolGroups("Is my FIR 123 of 2025 available?"), ["fir"]);
  assert.deepEqual(pickToolGroups("Find cases filed against my builder"), ["search"]);
  assert.deepEqual(pickToolGroups("Which judge sits in Pune district court?"), ["courts"]);
  assert.deepEqual(pickToolGroups("hello"), []);
});

test("ecourts agent: off without a key or when disabled, and then never connects", async () => {
  const saved = { key: process.env.ECOURTS_API_KEY, flag: process.env.ECOURTS_MCP_ENABLED };
  try {
    delete process.env.ECOURTS_API_KEY;
    assert.equal(isEcourtsAgentEnabled(), false);
    assert.equal(await openEcourtsTools(), null);
    process.env.ECOURTS_API_KEY = "test-key";
    process.env.ECOURTS_MCP_ENABLED = "false";
    assert.equal(isEcourtsAgentEnabled(), false);
    assert.equal(await openEcourtsTools(), null);
  } finally {
    if (saved.key === undefined) delete process.env.ECOURTS_API_KEY; else process.env.ECOURTS_API_KEY = saved.key;
    if (saved.flag === undefined) delete process.env.ECOURTS_MCP_ENABLED; else process.env.ECOURTS_MCP_ENABLED = saved.flag;
  }
});

test("ecourts agent: results drop the server's raw JSON copy and are capped", async () => {
  const { resultText } = await import("../src/lib/ecourts-agent");
  const res = { content: [{ type: "text", text: "IPC 498A -> BNS 85" }, { type: "text", text: "\n\n<raw_json>\n{\"a\":1}\n</raw_json>" }] };
  assert.equal(resultText(res), "IPC 498A -> BNS 85");
  assert.match(resultText({ content: [{ type: "text", text: "x".repeat(9000) }] }), /\[truncated\]$/);
  assert.match(resultText({ content: [{ type: "text", text: "no such CNR" }], isError: true }), /^Lookup failed/);
});

test("ecourts agent: cache keys ignore argument order and letter case", async () => {
  const { stableJson } = await import("../src/lib/ecourts-agent");
  assert.equal(stableJson({ act: "BNS", section: "318" }), stableJson({ section: "318 ", act: "bns" }));
  assert.notEqual(stableJson({ act: "BNS", section: "318" }), stableJson({ act: "BNS", section: "319" }));
});
