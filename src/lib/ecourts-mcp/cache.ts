/**
 * A small in-memory cache for tool answers that change rarely (statute
 * text, the court directory). Case data is never cached.
 */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const entries = new Map<string, { text: string; at: number }>();

export function readCache(key: string): string | undefined {
  const hit = entries.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    entries.delete(key);
    return undefined;
  }
  return hit.text;
}

export function writeCache(key: string, text: string): void {
  if (entries.size >= CACHE_MAX_ENTRIES) {
    // Maps keep insertion order: drop the oldest entry.
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }
  entries.set(key, { text, at: Date.now() });
}

export function clearEcourtsCache(): void {
  entries.clear();
}

/** Same arguments in any order, spacing or letter case give the same key. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${k}:${stableJson((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return typeof value === "string" ? JSON.stringify(value.trim().toLowerCase()) : JSON.stringify(value);
}
