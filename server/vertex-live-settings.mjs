export const DEFAULT_VERTEX_LIVE_SILENCE_MS = 1400;
export const MAX_VERTEX_LIVE_SILENCE_MS = 2000;

/** Keep configured trailing silence within the range accepted by Vertex Live. */
export function resolveVertexLiveSilenceMs(setting = "") {
  const duration = Number(setting.trim() || DEFAULT_VERTEX_LIVE_SILENCE_MS);
  const requested = Number.isSafeInteger(duration) && duration >= 0
    ? duration
    : DEFAULT_VERTEX_LIVE_SILENCE_MS;
  return Math.min(requested, MAX_VERTEX_LIVE_SILENCE_MS);
}
