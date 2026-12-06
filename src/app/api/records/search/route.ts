import { NextRequest, NextResponse } from "next/server";
import {
  RecordsApiError,
  buildSearchResponseSummary,
  clearRecordsSearchCache,
  searchRecordsV2All,
} from "@/lib/records-search";
import { recordCounterEvent } from "@/lib/counters";

export const runtime = "nodejs";
export const maxDuration = 120;

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "local";
}

function errorPayload(err: unknown) {
  if (err instanceof RecordsApiError) {
    return {
      httpStatus: err.status,
      body: {
        error: err.message,
        errorType: err.errorType,
        status: err.status,
        upstreamCode: err.upstreamCode,
        elapsedMs: err.elapsedMs,
        partialData: err.partialResults
          ? buildSearchResponseSummary(err.partialResults, false)
          : undefined,
      },
    };
  }
  return {
    httpStatus: 502,
    body: {
      error: "Could not complete the search. Please try again.",
      errorType: "UPSTREAM_SERVER",
      status: 502,
      upstreamCode: "UNKNOWN",
      elapsedMs: 0,
    },
  };
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      {
        error: "Invalid request body.",
        errorType: "VALIDATION",
        status: 400,
        upstreamCode: "INVALID_JSON",
        elapsedMs: 0,
      },
      { status: 400 }
    );
  }

  const wantsStream = req.headers
    .get("accept")
    ?.includes("application/x-ndjson");

  if (!wantsStream) {
    try {
      const result = await searchRecordsV2All(body, clientIp);
      return NextResponse.json(result);
    } catch (err) {
      const { httpStatus, body: payload } = errorPayload(err);
      return NextResponse.json(payload, { status: httpStatus });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendLine = (obj: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      };
      try {
        const result = await searchRecordsV2All(body, clientIp, {
          onPage: (cards, count, truncated) =>
            sendLine({ type: "page", cards, count, truncated }),
        });
        sendLine({ type: "done", data: result });
        recordCounterEvent("records_search");
      } catch (err) {
        const { body: payload } = errorPayload(err);
        sendLine({ type: "error", ...payload });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function DELETE() {
  clearRecordsSearchCache();
  return NextResponse.json({ ok: true });
}
