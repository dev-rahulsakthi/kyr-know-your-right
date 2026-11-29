import { NextRequest, NextResponse } from "next/server";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";

export async function POST(req: NextRequest) {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "SARVAM_API_KEY is not configured. Use browser Web Speech API.",
        fallback: true,
      },
      { status: 503 }
    );
  }

  try {
    const incomingForm = await req.formData();
    const file = incomingForm.get("file");
    const languageCode = (incomingForm.get("language_code") as string) || "en-IN";

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Audio file is required." },
        { status: 400 }
      );
    }

    const sarvamForm = new FormData();
    sarvamForm.append("file", file, "recording.wav");
    sarvamForm.append("model", "saaras:v3");
    sarvamForm.append("mode", "transcribe");
    sarvamForm.append("language_code", languageCode);

    const response = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: sarvamForm,
    });

    if (!response.ok) {
      const isQuotaOrAuth =
        response.status === 401 ||
        response.status === 402 ||
        response.status === 403 ||
        response.status === 429;
      return NextResponse.json(
        {
          error: isQuotaOrAuth
            ? "Sarvam voice quota or auth error. Falling back to browser speech."
            : "Speech-to-text service returned an error. Please try again.",
          fallback: isQuotaOrAuth,
        },
        { status: isQuotaOrAuth ? response.status : 502 }
      );
    }

    const data = (await response.json()) as { transcript?: string };
    const transcript = (data.transcript || "").trim();

    return NextResponse.json({ transcript });
  } catch {
    return NextResponse.json(
      { error: "Could not process audio. Please try again." },
      { status: 500 }
    );
  }
}
