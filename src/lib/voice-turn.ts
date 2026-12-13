export type VoiceTurnLog = (event: string, details?: Record<string, unknown>) => void;

let nextTurn = 0;

export function createVoiceTurn(source: "manual" | "hands-free" | "follow-up") {
  const id = `${Date.now().toString(36)}-${++nextTurn}`;
  const log: VoiceTurnLog = (event, details) =>
    console.debug("[voice-turn]", { turnId: id, source, event, ...details });
  return { id, log };
}

export type VoiceTurn = ReturnType<typeof createVoiceTurn>;

// Allow Vertex to use its provider timeout budget before trying device recognition.
const STT_REQUEST_TIMEOUT_MS = 25_000;

export async function transcribeVoiceTurn(wavBlob: Blob, turn: VoiceTurn, signal?: AbortSignal) {
  const form = new FormData();
  form.append("file", wavBlob, "recording.wav");
  form.append("language_code", "unknown");
  const timeout = AbortSignal.timeout(STT_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch("/api/stt", {
      method: "POST",
      body: form,
      headers: { "x-kyr-voice-turn": turn.id },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const data = await response.json();
    const transcript = typeof data.transcript === "string" ? data.transcript.trim() : "";
    if (!response.ok || !transcript) {
      turn.log("sttFailure", {
        provider: "vertex", status: response.status,
        reason: data.reason ?? (response.ok ? "empty" : "http-error"),
      });
      return null;
    }
    turn.log("sttResult", {
      provider: response.headers.get("x-kyr-stt-provider") ?? "vertex",
      transcriptLength: transcript.length,
    });
    return {
      transcript,
      detectedLanguage: data.detectedLanguage,
      languageProbability: data.languageProbability,
    };
  } catch {
    turn.log("sttFailure", {
      provider: "vertex",
      reason: signal?.aborted ? "aborted" : timeout.aborted ? "timeout" : "network",
    });
    return null;
  }
}
