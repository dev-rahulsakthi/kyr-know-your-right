import { NextResponse } from "next/server";

export async function GET() {
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const ecourtsConfigured = Boolean(process.env.ECOURTS_API_KEY?.trim());

  const activeLlm = geminiConfigured
    ? "gemini"
    : anthropicConfigured
    ? "claude"
    : "demo";

  return NextResponse.json({
    sarvamConfigured,
    geminiConfigured,
    anthropicConfigured,
    ecourtsConfigured,
    demoMode: activeLlm === "demo",
    activeLlm,
  });
}
