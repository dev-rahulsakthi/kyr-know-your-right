import { NextResponse } from "next/server";
import { outboundFetch } from "@/lib/http";
import {
  SARVAM_TTS_ENDPOINT,
  SARVAM_TTS_MODEL,
  classifySarvamHttpStatus,
  logSarvamStartupStatus,
  sanitizeBodyForLog,
  type SarvamFailureReason,
} from "@/lib/sarvam";
import { SARVAM_BULBUL_V3_SPEAKERS } from "@/lib/voices";

const DIAGNOSTIC_LANGS = [
  "en-IN",
  "hi-IN",
  "kn-IN",
  "ta-IN",
  "te-IN",
  "mr-IN",
  "bn-IN",
] as const;

export interface SarvamDiagnosticEntry {
  languageCode: string;
  ok: boolean;
  status: number;
  reason?: SarvamFailureReason;
  ms: number;
}

export async function GET() {
  const configured = logSarvamStartupStatus();
  const apiKey = process.env.SARVAM_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json({
      configured: false,
      ok: false,
      reason: "missing_key" as SarvamFailureReason,
      results: DIAGNOSTIC_LANGS.map((languageCode) => ({
        languageCode,
        ok: false,
        status: 503,
        reason: "missing_key" as SarvamFailureReason,
        ms: 0,
      })),
    });
  }

  const results: SarvamDiagnosticEntry[] = await Promise.all(
    DIAGNOSTIC_LANGS.map(async (languageCode) => {
      const t0 = Date.now();
      try {
        const res = await outboundFetch(SARVAM_TTS_ENDPOINT, {
          method: "POST",
          headers: {
            "api-subscription-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: "Namaste, this is a test",
            target_language_code: languageCode,
            model: SARVAM_TTS_MODEL,
            speaker: SARVAM_BULBUL_V3_SPEAKERS.female,
            pace: 1.0,
          }),
          timeoutMs: 12_000,
        });
        const ms = Date.now() - t0;
        if (!res.ok) {
          const snippet = sanitizeBodyForLog(await res.text().catch(() => ""));
          const reason = classifySarvamHttpStatus(res.status);
          console.error(
            `[sarvam:diag] lang=${languageCode} status=${res.status} reason=${reason} body="${snippet}"`
          );
          return { languageCode, ok: false, status: res.status, reason, ms };
        }
        const data = (await res.json().catch(() => null)) as { audios?: unknown } | null;
        const validAudio =
          Boolean(data) &&
          Array.isArray(data?.audios) &&
          data.audios.length > 0 &&
          typeof data.audios[0] === "string";
        if (!validAudio) {
          return {
            languageCode,
            ok: false,
            status: 502,
            reason: "decode_failure" as SarvamFailureReason,
            ms,
          };
        }
        return { languageCode, ok: true, status: res.status, ms };
      } catch (err) {
        const ms = Date.now() - t0;
        const msg = err instanceof Error ? err.message : "";
        const isTimeout = err instanceof Error && (err.name === "AbortError" || /timeout/i.test(msg));
        return {
          languageCode,
          ok: false,
          status: isTimeout ? 504 : 502,
          reason: (isTimeout ? "timeout" : "network") as SarvamFailureReason,
          ms,
        };
      }
    })
  );

  const allOk = results.every((r) => r.ok);
  const firstFailure = results.find((r) => !r.ok);

  return NextResponse.json({
    configured: true,
    ok: allOk,
    reason: firstFailure?.reason,
    results,
  });
}
