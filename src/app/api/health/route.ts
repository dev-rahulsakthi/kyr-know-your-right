import { NextRequest, NextResponse } from "next/server";
import { getDeepHealthStatus } from "../../../lib/health-deep";
import { isCountersEnabled } from "../../../lib/counters";
import { getVertexLiveConfig } from "../../../lib/vertex-live";

export async function GET(req: NextRequest) {
  const vertexLive = getVertexLiveConfig();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const ecourtsConfigured = Boolean(process.env.ECOURTS_API_KEY?.trim());

  const activeLlm = groqConfigured
    ? "groq"
    : geminiConfigured
    ? "gemini"
    : anthropicConfigured
    ? "claude"
    : "none";

  const isDeep = req?.nextUrl?.searchParams?.get("deep") === "1";
  if (!isDeep) {
    return NextResponse.json({
      sarvamConfigured: false,
      sttConfigured: vertexLive.configured,
      groqConfigured,
      geminiConfigured,
      anthropicConfigured,
      ecourtsConfigured,
      aiAvailable: activeLlm !== "none",
      activeLlm,
      countersEnabled: isCountersEnabled(),
      vertexLiveConfigured: vertexLive.configured,
      vertexLiveWsUrl: vertexLive.publicWsUrl,
    });
  }

  const payload = await getDeepHealthStatus();
  return NextResponse.json(payload);
}
