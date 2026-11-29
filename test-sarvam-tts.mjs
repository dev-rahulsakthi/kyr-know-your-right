import fs from "node:fs";
import { SarvamAIClient } from "sarvamai";

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) {
  console.error("SARVAM_API_KEY is not set in the environment.");
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });

const response = await client.textToSpeech.convert({
  text: "नमस्कार! वेतन प्रदान कायद्यानुसार तुम्हाला तुमचा पगार वेळेत मिळण्याचा हक्क आहे.",
  target_language_code: "mr-IN",
  model: "bulbul:v3",
  speaker: "shubh",
});

const audioBase64 = response.audios?.[0];
if (!audioBase64) {
  console.error("No audio returned from Sarvam TTS.");
  process.exit(1);
}

const audioBuffer = Buffer.from(audioBase64, "base64");
fs.writeFileSync("sarvam-test.wav", audioBuffer);

console.log("Sarvam TTS call succeeded!");
console.log("Model: bulbul:v3 | Speaker: shubh | Language: mr-IN");
console.log(`Saved audio to sarvam-test.wav (${audioBuffer.length} bytes)`);
