import type { JSONSchema7 } from "ai";

/** Tool answers are cut to this many characters before the model reads them. */
export const MAX_RESULT_CHARS = 2_500;

const NEVER_PARAMS = new Set(["raw_full", "includePdf", "pdfBase64", "signed"]);

/**
 * A tool's input schema without raw-dump options, unlisted filters, long
 * option lists (the server still checks them) or long parameter notes.
 */
export function compactSchema(schema: JSONSchema7, keep?: readonly string[]): JSONSchema7 {
  const props: Record<string, JSONSchema7> = {};
  const all = Object.entries(schema.properties ?? {}) as Array<[string, JSONSchema7 | boolean]>;
  const noteLength = keep ? 50 : 70;
  for (const [key, raw] of all) {
    if (NEVER_PARAMS.has(key) || typeof raw === "boolean") continue;
    if (keep && !keep.includes(key)) continue;
    const { description, enum: choices, ...rest } = raw;
    const kept: JSONSchema7 = choices && choices.length <= 10 ? { ...rest, enum: choices } : rest;
    props[key] = description ? { ...kept, description: description.slice(0, noteLength) } : kept;
  }
  return {
    type: "object",
    properties: props,
    ...(schema.required ? { required: schema.required.filter((k: string) => k in props) } : {}),
  };
}

/** The text of a tool answer, without the server's duplicate raw JSON, capped. */
export function resultText(res: unknown): string {
  const r = res as { content?: Array<{ type: string; text?: string }>; isError?: boolean };
  const text = Array.isArray(r?.content)
    ? r.content
        .filter((c) => c.type === "text" && c.text)
        .map((c) => c.text!.replace(/<raw_json>[\s\S]*?(<\/raw_json>|$)/g, "").trim())
        .filter(Boolean)
        .join("\n")
    : JSON.stringify(res ?? "");
  const cut = text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n[truncated]` : text;
  return r?.isError ? `Lookup failed: ${cut}` : cut;
}
