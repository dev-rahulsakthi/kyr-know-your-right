import { NextRequest, NextResponse } from "next/server";
import {
  getStatsSnapshot,
  verifyStatsBearerToken,
} from "../../../lib/counters";

export async function GET(req: NextRequest) {
  const authResult = verifyStatsBearerToken(req.headers.get("authorization"));
  if (authResult === "missing_config") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (authResult === "unauthorized") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(getStatsSnapshot());
}
