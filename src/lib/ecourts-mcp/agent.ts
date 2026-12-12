import { dynamicTool, jsonSchema, type JSONSchema7, type ToolSet } from "ai";
import { ALL_TOOL_GROUPS, toolSpec, type ToolGroup } from "./catalog";
import { callEcourtsTool, isEcourtsMcpEnabled, listEcourtsTools } from "./client";
import { compactSchema } from "./results";

/** Most lookups one question may make before the model must answer. */
export const MAX_TOOL_CALLS = 3;

/**
 * How the assistant uses the tools, for any legal problem: understand it,
 * find the law, find the person's case, name the people and the help
 * available, then one next step.
 */
export const ECOURTS_PLAYBOOK = `You can look up live Indian court data with tools. For any legal problem, work through these steps, one short spoken step per reply:
1. The situation: say in one line what you understood. If a key fact is missing (the state, a CNR or FIR number, the police station), ask ONE question.
2. The law: name the section(s) that apply, from the statute tools. For an old IPC/CrPC/Evidence Act section, first map_provision with the old act, then lookup_offence on the new section if bail or punishment matters. A section with several sub-sections can differ (bailable in one, not in another): say which fits, or that it depends.
3. Their case: with a CNR or FIR number, look it up: court, stage, next date, last order, whether it is listed soon. If LOADED CASE DETAILS are in the context, use them and do not fetch the same case again.
4. The people: the lawyers on record for each side and the judge, from the case data. If the user has no lawyer: free legal aid from NALSA 15100 or the District Legal Services Authority at their district court. If they want help finding a lawyer, point them to the "Find a lawyer" screen in KYR; do not search for advocates in chat.
5. The next step: one concrete thing to do now, and any deadline.
Rules:
- Use tools only when the answer needs live court or statute data; not for general questions.
- A CNR or FIR number the user gives is consent to look that case up. Never search for a private person by name, even if asked: for their own or a family member's case, ask for the CNR or FIR number, or point them to "Check my records" in the app, which asks for consent. If they ask about someone else (a neighbour, a stranger), say politely that you can only help with their own or their family's case, and do not ask for that person's case number.
- Never state a hearing date, order, party, lawyer, status or what a section says unless a tool or the context gave it. If a lookup fails or finds nothing, say so plainly.
- Never ask the user for a code (state, district, police station, court). Find it yourself: get_fir_locations for police stations, find_filter_values, get_states or get_districts for the rest.
- Court facts (which courts, judges, cause lists) come from the court tools, not memory.
- At most ${MAX_TOOL_CALLS} lookups, then answer. Speak naturally, like a helpful person: do not label the steps, no headings, no tables, no raw codes; a few short sentences. Never promise an outcome; never tell anyone to pay to settle a case.`;

/**
 * The allowed tools of the given groups, ready for the model; null if the
 * eCourts tools are off or the server cannot be reached in time (the
 * assistant then answers without them).
 */
export async function buildEcourtsTools(
  groups: readonly ToolGroup[] = ALL_TOOL_GROUPS
): Promise<ToolSet | null> {
  if (!isEcourtsMcpEnabled() || groups.length === 0) return null;
  try {
    const offered = await listEcourtsTools();
    const tools: ToolSet = {};
    for (const def of offered) {
      const spec = toolSpec(def.name);
      if (!spec || !groups.includes(spec.group)) continue;
      tools[def.name] = dynamicTool({
        // Our own short descriptions: the server's push requests past Groq's free-tier limit.
        description: spec.description,
        inputSchema: jsonSchema(compactSchema(def.inputSchema as JSONSchema7, spec.params)),
        execute: (args) => callEcourtsTool(def.name, args as Record<string, unknown>),
      });
    }
    return Object.keys(tools).length > 0 ? tools : null;
  } catch (err) {
    console.warn(
      JSON.stringify({ ecourts_mcp: "unavailable", reason: (err as Error)?.message?.slice(0, 120) })
    );
    return null;
  }
}
