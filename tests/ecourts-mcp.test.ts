import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_ECOURTS_TOOLS,
  buildEcourtsTools,
  compactSchema,
  isEcourtsMcpEnabled,
  pickToolGroups,
  pickToolGroupsForConversation,
  resultText,
  stableJson,
} from "../src/lib/ecourts-mcp";
import { selectRelevantLawFiles } from "../src/lib/laws";

test("ecourts-mcp: each message gets only the tool groups it needs", () => {
  assert.deepEqual(pickToolGroups("What is happening in MHPU010012342023?"), ["case"]);
  assert.deepEqual(pickToolGroups("Is section 318 of BNS bailable?"), ["statute"]);
  assert.deepEqual(pickToolGroups("Is my FIR 123 of 2025 available?"), ["fir"]);
  assert.deepEqual(pickToolGroups("Find cases filed against my builder"), ["search"]);
  assert.deepEqual(pickToolGroups("Which judge sits in Pune district court?"), ["courts"]);
  assert.deepEqual(pickToolGroups("hello"), []);
  assert.deepEqual(pickToolGroups("My landlord keeps my deposit"), []);
});

test("ecourts-mcp: follow-up turns keep the tools the conversation was using", () => {
  const history = [
    { role: "user", text: "My son's FIR is 45 of 2026 at Anna Nagar station" },
    { role: "assistant", text: "I found it. The offence is ..." },
  ];
  assert.deepEqual(pickToolGroupsForConversation("and what happens now?", history), ["fir"]);
  // Only the user's last two turns count.
  const old = [{ role: "user", text: "Is section 318 bailable?" }, { role: "user", text: "ok" }, { role: "user", text: "thanks" }];
  assert.deepEqual(pickToolGroupsForConversation("hello", old), []);
});

test("ecourts-mcp: electoral roll, paid purchases and the account's legal checks are never offered", () => {
  for (const name of ["search_electoral_roll", "lookup_epic", "get_electoral_capabilities", "submit_legal_check", "get_legal_check", "list_legal_checks", "get_fir_pdf", "buy_credits"]) {
    assert.equal(ALLOWED_ECOURTS_TOOLS.includes(name), false, name);
  }
  assert.equal(ALLOWED_ECOURTS_TOOLS.length, 37);
});

test("ecourts-mcp: off without a key or when disabled, and then never connects", async () => {
  const saved = { key: process.env.ECOURTS_API_KEY, flag: process.env.ECOURTS_MCP_ENABLED };
  try {
    delete process.env.ECOURTS_API_KEY;
    assert.equal(isEcourtsMcpEnabled(), false);
    assert.equal(await buildEcourtsTools(["statute"]), null);
    process.env.ECOURTS_API_KEY = "test-key";
    process.env.ECOURTS_MCP_ENABLED = "false";
    assert.equal(isEcourtsMcpEnabled(), false);
    assert.equal(await buildEcourtsTools(["statute"]), null);
    delete process.env.ECOURTS_MCP_ENABLED;
    assert.equal(await buildEcourtsTools([]), null);
  } finally {
    if (saved.key === undefined) delete process.env.ECOURTS_API_KEY; else process.env.ECOURTS_API_KEY = saved.key;
    if (saved.flag === undefined) delete process.env.ECOURTS_MCP_ENABLED; else process.env.ECOURTS_MCP_ENABLED = saved.flag;
  }
});

test("ecourts-mcp: answers drop the server's raw JSON copy and are capped", () => {
  const res = { content: [{ type: "text", text: "IPC 498A -> BNS 85" }, { type: "text", text: "\n\n<raw_json>\n{\"a\":1}\n</raw_json>" }] };
  assert.equal(resultText(res), "IPC 498A -> BNS 85");
  assert.match(resultText({ content: [{ type: "text", text: "x".repeat(9000) }] }), /\[truncated\]$/);
  assert.match(resultText({ content: [{ type: "text", text: "no such CNR" }], isError: true }), /^Lookup failed/);
});

test("ecourts-mcp: schemas lose raw-dump options, unlisted filters and long option lists", () => {
  const schema = compactSchema(
    {
      type: "object",
      properties: {
        cnr: { type: "string", description: "x".repeat(300) },
        raw_full: { type: "boolean" },
        sortBy: { type: "string", enum: Array.from({ length: 20 }, (_, i) => `f${i}`) },
        sortOrder: { type: "string", enum: ["asc", "desc"] },
      },
      required: ["cnr", "raw_full"],
    },
    undefined
  );
  assert.deepEqual(Object.keys(schema.properties ?? {}), ["cnr", "sortBy", "sortOrder"]);
  assert.equal((schema.properties!.sortBy as { enum?: unknown }).enum, undefined);
  assert.deepEqual((schema.properties!.sortOrder as { enum?: unknown }).enum, ["asc", "desc"]);
  assert.deepEqual(schema.required, ["cnr"]);
  assert.ok(String((schema.properties!.cnr as { description?: string }).description).length <= 70);
  assert.deepEqual(Object.keys(compactSchema({ type: "object", properties: { a: { type: "string" }, b: { type: "string" } } }, ["b"]).properties ?? {}), ["b"]);
});

test("ecourts-mcp: cache keys ignore argument order, spacing and letter case", () => {
  assert.equal(stableJson({ act: "BNS", section: "318" }), stableJson({ section: "318 ", act: "bns" }));
  assert.notEqual(stableJson({ act: "BNS", section: "318" }), stableJson({ act: "BNS", section: "319" }));
});

test("laws: the arrest and custody summary is an ordinary topic file", () => {
  assert.equal(selectRelevantLawFiles("The police took my son and he is in custody")[0]?.fileName, "arrest_custody_rights.txt");
  assert.equal(selectRelevantLawFiles("Police refused to register my FIR", "police_fir")[0]?.fileName, "fir_process_bnss.txt");
});
