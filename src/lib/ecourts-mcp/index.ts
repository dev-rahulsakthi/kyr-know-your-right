/**
 * KYR's connection to the eCourtsIndia MCP server: live case, statute, FIR
 * and court data for the assistant.
 *
 * - catalog.ts  which tools are allowed, in groups, and which a message needs
 * - client.ts   the shared connection and calling one tool (with caching)
 * - agent.ts    the tools as the model sees them, and how to use them
 * - results.ts  trimming schemas and answers to a size the model can afford
 * - cache.ts    day-long cache for answers that change rarely
 */
export {
  ALL_TOOL_GROUPS,
  ALLOWED_ECOURTS_TOOLS,
  needsSpecificLookup,
  pickToolGroups,
  pickToolGroupsForConversation,
  type ToolGroup,
} from "./catalog";
export { callEcourtsTool, callEcourtsToolData, isEcourtsMcpEnabled } from "./client";
export { buildEcourtsTools, ECOURTS_PLAYBOOK, MAX_TOOL_CALLS } from "./agent";
export { compactSchema, resultText } from "./results";
export { clearEcourtsCache, stableJson } from "./cache";
