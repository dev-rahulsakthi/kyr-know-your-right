import { NextRequest, NextResponse } from "next/server";
import { getDeepHealthStatus } from "../../../lib/health-deep";
import { isCountersEnabled } from "../../../lib/counters";

export async function GET(req: NextRequest) {
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const ecourtsConfigured = Boolean(process.env.ECOURTS_API_KEY?.trim());

  const activeLlm = groqConfigured
    ? "groq"
    : geminiConfigured
    ? "gemini"
    : anthropicConfigured
    ? "claude"
    : "demo";

  const isDeep = req?.nextUrl?.searchParams?.get("deep") === "1";
  if (!isDeep) {
    return NextResponse.json({
      sarvamConfigured,
      groqConfigured,
      geminiConfigured,
      anthropicConfigured,
      ecourtsConfigured,
      demoMode: activeLlm === "demo",
      activeLlm,
      countersEnabled: isCountersEnabled(),
    });
  }

  const payload = await getDeepHealthStatus();
  return NextResponse.json(payload);
}
