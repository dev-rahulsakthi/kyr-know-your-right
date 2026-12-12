import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_ECOURTS_TOOLS,
  isEcourtsAgentEnabled,
  needsEcourtsTools,
  openEcourtsTools,
} from "../src/lib/ecourts-agent";

test("ecourts agent: only court and law questions open the tools", () => {
  assert.equal(needsEcourtsTools("What is happening in MHPU010012342023?"), true);
  assert.equal(needsEcourtsTools("Is section 318 of BNS bailable?"), true);
  assert.equal(needsEcourtsTools("What is IPC 420 under BNS?"), true);
  assert.equal(needsEcourtsTools("धारा 318 क्या है?"), true);
  assert.equal(needsEcourtsTools("hello"), false);
  assert.equal(needsEcourtsTools("My landlord keeps my deposit"), false);
});

test("ecourts agent: no privacy-risky or paid tools are allowed", () => {
  const banned = ["search_electoral_roll", "lookup_epic", "submit_legal_check", "get_fir_pdf", "buy_credits", "search_cases", "bulk_refresh_cases"];
  for (const name of banned) {
    assert.equal((ALLOWED_ECOURTS_TOOLS as readonly string[]).includes(name), false, name);
  }
  assert.ok(ALLOWED_ECOURTS_TOOLS.length <= 8);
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
