import { NextRequest, NextResponse } from "next/server";
import { EcourtsApiError, fetchCaseByCnr } from "@/lib/ecourts";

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

  try {
    const normalizedCase = await fetchCaseByCnr(cnrParam);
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
