import { NextResponse } from "next/server";
import { RecordsApiError, getFacetsCatalog } from "@/lib/records-search";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  try {
    const catalog = await getFacetsCatalog();
    return NextResponse.json(catalog);
  } catch (err) {
    if (err instanceof RecordsApiError) {
      return NextResponse.json(
        {
          error: err.message,
          errorType: err.errorType,
          status: err.status,
          upstreamCode: err.upstreamCode,
          elapsedMs: err.elapsedMs,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error: "Could not load states and districts right now.",
        errorType: "UPSTREAM_SERVER",
        status: 502,
        upstreamCode: "UNKNOWN",
        elapsedMs: 0,
      },
      { status: 502 }
    );
  }
}
