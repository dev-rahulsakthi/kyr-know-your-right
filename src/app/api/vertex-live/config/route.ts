import { NextResponse } from "next/server";
import { getVertexLiveConfig } from "@/lib/vertex-live";

export async function GET() {
  const config = getVertexLiveConfig();
  return NextResponse.json({
    configured: config.configured,
    location: config.location,
    model: config.model,
    wsPath: config.wsPath,
    wsPort: config.wsPort,
    wsUrl: config.publicWsUrl,
    fallbackProvider: config.configured ? "vertex" : "device",
  });
}
