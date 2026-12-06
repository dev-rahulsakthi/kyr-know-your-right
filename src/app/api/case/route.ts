import { NextRequest, NextResponse } from "next/server";
import { EcourtsApiError, fetchCaseByCnr, refreshCaseByCnr } from "@/lib/ecourts";
import { recordCounterEvent } from "@/lib/counters";

export async function GET(req: NextRequest) {
  if (!process.env.ECOURTS_API_KEY?.trim()) {
    return NextResponse.json(
      {
        error: "Case lookup is not configured.",
        notConfigured: true,
      },
      { status: 503 }
    );
  }

  const cnrParam = req.nextUrl.searchParams.get("cnr")?.trim();
  if (!cnrParam) {
    return NextResponse.json(
      {
        error:
          "Please enter a 16-character CNR number (4 letters followed by 12 digits).",
      },
      { status: 400 }
    );
  }

  const includeProvisions =
    req.nextUrl.searchParams.get("includeProvisions") === "1";
  const bypassCache = req.nextUrl.searchParams.get("fresh") === "1";

  try {
    const normalizedCase = await fetchCaseByCnr(cnrParam, {
      includeProvisions,
      bypassCache,
    });
    recordCounterEvent("case_lookup");
    return NextResponse.json({ case: normalizedCase });
  } catch (err) {
    if (err instanceof EcourtsApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to look up case status right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!process.env.ECOURTS_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "Case lookup is not configured.", notConfigured: true },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as { cnr?: string; action?: string };
    const cnr = typeof body.cnr === "string" ? body.cnr.trim() : "";
    if (!cnr || body.action !== "refresh") {
      return NextResponse.json(
        { error: "Invalid refresh request." },
        { status: 400 }
      );
    }
    const result = await refreshCaseByCnr(cnr);
    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof EcourtsApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to queue case refresh right now." },
      { status: 500 }
    );
  }
}
