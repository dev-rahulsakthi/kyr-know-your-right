import { outboundFetch } from "./http";

export interface DeepServiceStatus {
  configured: boolean;
  reachable: "yes" | "no" | "not checked";
  latencyMs: number | null;
}

export interface DeepHealthPayload {
  sarvamConfigured: boolean;
  wisprFlowEnabled: boolean;
  wisprFlowConfigured: boolean;
  sttConfigured: boolean;
  groqConfigured: boolean;
  geminiConfigured: boolean;
  anthropicConfigured: boolean;
  ecourtsConfigured: boolean;
  aiAvailable: boolean;
  activeLlm: "groq" | "gemini" | "claude" | "none";
  services: {
    sarvam: DeepServiceStatus;
    groq: DeepServiceStatus;
    gemini: DeepServiceStatus;
    anthropic: DeepServiceStatus;
    ecourts: DeepServiceStatus;
  };
  checkedAt: number;
}

const DEEP_CACHE_TTL_MS = 60_000;
let cachedDeepHealth: { expiresAt: number; payload: DeepHealthPayload } | null =
  null;

export function clearDeepHealthCacheForTests(): void {
  cachedDeepHealth = null;
}

async function probeService(
  configured: boolean,
  probeFn: () => Promise<Response>
): Promise<DeepServiceStatus> {
  if (!configured) {
    return { configured: false, reachable: "not checked", latencyMs: null };
  }
  const start = Date.now();
  try {
    const res = await probeFn();
    const latencyMs = Date.now() - start;
    return {
      configured: true,
      reachable: res.status < 500 ? "yes" : "no",
      latencyMs,
    };
  } catch {
    return {
      configured: true,
      reachable: "no",
      latencyMs: Date.now() - start,
    };
  }
}

export async function getDeepHealthStatus(opts?: {
  fetcher?: typeof fetch;
}): Promise<DeepHealthPayload> {
  if (cachedDeepHealth && cachedDeepHealth.expiresAt > Date.now()) {
    return cachedDeepHealth.payload;
  }

  const fetcher = opts?.fetcher ?? fetch;
  const sarvamKey = process.env.SARVAM_API_KEY?.trim() || "";
  const wisprFlowEnabled =
    process.env.WISPR_FLOW_ENABLED?.trim().toLowerCase() === "true";
  const wisprFlowKey = process.env.WISPR_FLOW_API_KEY?.trim() || "";
  const groqKey = process.env.GROQ_API_KEY?.trim() || "";
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || "";
  const ecourtsKey = process.env.ECOURTS_API_KEY?.trim() || "";

  const sarvamConfigured = Boolean(sarvamKey);
  const wisprFlowConfigured = Boolean(wisprFlowKey);
  const sttConfigured = wisprFlowEnabled
    ? wisprFlowConfigured
    : sarvamConfigured;
  const groqConfigured = Boolean(groqKey);
  const geminiConfigured = Boolean(geminiKey);
  const anthropicConfigured = Boolean(anthropicKey);
  const ecourtsConfigured = Boolean(ecourtsKey);

  const activeLlm = groqConfigured
    ? "groq"
    : geminiConfigured
    ? "gemini"
    : anthropicConfigured
    ? "claude"
    : "none";

  const [sarvam, groq, gemini, anthropic, ecourts] = await Promise.all([
    probeService(sarvamConfigured, () =>
      outboundFetch("https://api.sarvam.ai/", {
        method: "HEAD",
        timeoutMs: 5000,
        retryOnServerOrNetwork: false,
        fetcher,
      })
    ),
    probeService(groqConfigured, () =>
      outboundFetch("https://api.groq.com/openai/v1/models", {
        method: "GET",
        headers: { Authorization: `Bearer ${groqKey}` },
        timeoutMs: 5000,
        retryOnServerOrNetwork: false,
        fetcher,
      })
    ),
    probeService(geminiConfigured, () =>
      outboundFetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "GET",
          timeoutMs: 5000,
          retryOnServerOrNetwork: false,
          fetcher,
        }
      )
    ),
    probeService(anthropicConfigured, () =>
      outboundFetch("https://api.anthropic.com/v1/models", {
        method: "GET",
        headers: {
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        timeoutMs: 5000,
        retryOnServerOrNetwork: false,
        fetcher,
      })
    ),
    probeService(ecourtsConfigured, () =>
      outboundFetch("https://webapi.ecourtsindia.com/api/partner/v2/facets/full", {
        method: "HEAD",
        headers: { Authorization: `Bearer ${ecourtsKey}` },
        timeoutMs: 5000,
        retryOnServerOrNetwork: false,
        fetcher,
      })
    ),
  ]);

  const payload: DeepHealthPayload = {
    sarvamConfigured,
    wisprFlowEnabled,
    wisprFlowConfigured,
    sttConfigured,
    groqConfigured,
    geminiConfigured,
    anthropicConfigured,
    ecourtsConfigured,
    aiAvailable: activeLlm !== "none",
    activeLlm,
    services: { sarvam, groq, gemini, anthropic, ecourts },
    checkedAt: Date.now(),
  };

  cachedDeepHealth = {
    expiresAt: Date.now() + DEEP_CACHE_TTL_MS,
    payload,
  };

  return payload;
}
