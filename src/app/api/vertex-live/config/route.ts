import { NextResponse } from "next/server";
import { getVertexLiveConfig } from "@/lib/vertex-live";

export async function GET() {
  const config = getVertexLiveConfig();
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());
  const wisprFlowEnabled =
    process.env.WISPR_FLOW_ENABLED?.trim().toLowerCase() === "true";
  const wisprFlowConfigured = Boolean(process.env.WISPR_FLOW_API_KEY?.trim());

  const fallbackProvider =
    wisprFlowEnabled && wisprFlowConfigured
      ? "wispr"
      : sarvamConfigured
      ? "sarvam"
      : "browser";

  return NextResponse.json({
    configured: config.configured,
    location: config.location,
    model: config.model,
    wsPath: config.wsPath,
    wsPort: config.wsPort,
    wsUrl: config.publicWsUrl,
    fallbackProvider,
  });
}
