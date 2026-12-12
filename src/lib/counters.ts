import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const ALLOWED_COUNTER_KEYS = [
  "chat_turn",
  "chat_fallback",
  "chat_emergency",
  "stt_request",
  "tts_request",
  "case_lookup",
  "records_search",
  "local_law_hit",
  "ai_fallback",
  "error_5xx",
  "cyber_visit",
  "cyber_story_submitted",
  "cyber_voice_started",
  "cyber_voice_completed",
  "cyber_details_ready",
  "cyber_portal_copied",
  "cyber_bank_letter_copied",
  "cyber_call_tapped",
  "cyber_reminder_downloaded",
] as const;

export type CounterKey = (typeof ALLOWED_COUNTER_KEYS)[number];

const ALLOWED_SET = new Set<string>(ALLOWED_COUNTER_KEYS);
const FLUSH_INTERVAL_MS = 60_000;

type DailyCounts = Partial<Record<CounterKey, number>>;
type StoreShape = Record<string, DailyCounts>;

let store: StoreShape = {};
let lastFlushAt = 0;
let dirty = false;
let loadedFromDir: string | null = null;
let shutdownHookRegistered = false;

export function isCountersEnabled(): boolean {
  return process.env.KYR_COUNTERS?.trim().toLowerCase() === "on";
}

function getCountersFilePath(): string {
  const dir =
    process.env.KYR_COUNTERS_DIR?.trim() ||
    path.join(process.cwd(), "data", "counters");
  return path.join(dir, "counters.json");
}

function getTodayUtcKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function ensureLoaded(): void {
  const filePath = getCountersFilePath();
  if (loadedFromDir === filePath) return;
  loadedFromDir = filePath;
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const sanitized: StoreShape = {};
        for (const [day, buckets] of Object.entries(parsed)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
          if (!buckets || typeof buckets !== "object") continue;
          const cleanDay: DailyCounts = {};
          for (const [k, v] of Object.entries(buckets)) {
            if (ALLOWED_SET.has(k) && typeof v === "number" && v >= 0) {
              cleanDay[k as CounterKey] = Math.floor(v);
            }
          }
          sanitized[day] = cleanDay;
        }
        store = sanitized;
      }
    }
  } catch {
    // Fall back to in-memory only
  }
}

export function flushCountersNow(): boolean {
  if (!dirty) return true;
  try {
    const filePath = getCountersFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), "utf8");
    lastFlushAt = Date.now();
    dirty = false;
    return true;
  } catch {
    // Directory unwritable -> continue in-memory silently
    return false;
  }
}

function registerShutdownFlush(): void {
  if (shutdownHookRegistered || typeof process === "undefined") return;
  shutdownHookRegistered = true;
  const onExit = () => {
    flushCountersNow();
  };
  process.once("SIGTERM", onExit);
  process.once("SIGINT", onExit);
}

export function recordCounterEvent(key: CounterKey, now = new Date()): void {
  if (!isCountersEnabled()) return;
  if (!ALLOWED_SET.has(key)) return;

  ensureLoaded();
  registerShutdownFlush();

  const day = getTodayUtcKey(now);
  if (!store[day]) {
    store[day] = {};
  }
  store[day][key] = (store[day][key] ?? 0) + 1;
  dirty = true;

  if (Date.now() - lastFlushAt >= FLUSH_INTERVAL_MS) {
    flushCountersNow();
  }
}

export function verifyStatsBearerToken(
  authHeader: string | null | undefined
): "missing_config" | "unauthorized" | "ok" {
  const expected = process.env.KYR_STATS_TOKEN?.trim() || "";
  if (!expected) return "missing_config";
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return "unauthorized";
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  const providedHash = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedHash, providedHash)
    ? "ok"
    : "unauthorized";
}

export interface DayStatsView {
  total: number;
  buckets: Partial<Record<CounterKey, number | "<5">>;
}

export function getStatsSnapshot(): {
  enabled: boolean;
  days: Record<string, DayStatsView>;
} {
  ensureLoaded();
  const days: Record<string, DayStatsView> = {};

  for (const [day, rawBuckets] of Object.entries(store)) {
    let total = 0;
    for (const key of ALLOWED_COUNTER_KEYS) {
      total += rawBuckets[key] ?? 0;
    }

    const buckets: Partial<Record<CounterKey, number | "<5">> = {};
    for (const key of ALLOWED_COUNTER_KEYS) {
      const val = rawBuckets[key] ?? 0;
      if (val === 0) continue;
      if (total < 20 && val < 5) {
        buckets[key] = "<5";
      } else {
        buckets[key] = val;
      }
    }

    days[day] = { total, buckets };
  }

  return {
    enabled: isCountersEnabled(),
    days,
  };
}

export function resetCountersForTest(): void {
  store = {};
  lastFlushAt = 0;
  dirty = false;
  loadedFromDir = null;
}
