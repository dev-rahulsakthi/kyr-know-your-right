# KYR (Know Your Right) — Demo Video Production Guide & Script

- **Target Length:** `2:30` (within 2–3 minutes)
- **Format:** `1920×1080` (16:9), 30/60 fps, with Voiceover Audio + Burned-in / `.srt` Captions
- **Brand Logo Path:** `D:\Rithik\kyr-know-your-right\public\kyr-logo.png`
- **Reference Deck:** `D:\Rithik\kyr-know-your-right\demo\KYR-Pitch-Deck.pdf`
- **Live App URL:** `http://localhost:3000` (`src/app/page.tsx`)

---

## 1. Core Voice-First Architecture (What the Video Highlights)

KYR is built around a **voice-first, privacy-first** pipeline so citizens who struggle with English or legal jargon can speak naturally and hear plain-language answers:

1. **Voice Input (`src/lib/audio-recorder.ts` + `src/app/api/stt/route.ts`)**
   - Captures **16 kHz mono PCM WAV** in the browser (with echo cancellation, noise suppression, and 29-second auto-stop).
   - Sends audio to **Sarvam AI (`saaras:v3`)** for Indian-language speech-to-text across 5 languages (`en-IN`, `hi-IN`, `mr-IN`, `ta-IN`, `bn-IN`).
   - **Resilience:** Automatically falls back to the browser's **Web Speech API (`SpeechRecognition`)** if the Sarvam key is missing, rate-limited, or quota-exhausted (`401/402/403/429`).
2. **Legal Reasoning & Live Grounding (`src/app/api/chat/route.ts` + `src/lib/llm.ts` + `src/lib/ecourts.ts`)**
   - Grounds answers with live **eCourtsIndia Partner API** data (16-char CNR lookup, `/v2/search`, cause lists, and Acts/Sections) plus curated topic action guides.
   - Multi-provider LLM waterfall: **Groq (`qwen/qwen3.8-27b`)** → **Google Gemini** (stateless Interactions API & multimodal `generateContent`) → **Anthropic Claude (`claude-sonnet-5-5`)** → offline statutory summaries (`src/lib/demo-responses.ts`).
3. **Voice Output (`src/app/api/tts/route.ts` + `src/lib/speech-client.ts`)**
   - Converts plain-language replies into natural speech using **Sarvam AI (`bulbul:v3`, speaker `shubh`)** with sentence-boundary chunking (`<= 2500` chars).
   - **Resilience:** Automatically falls back to client-side `window.speechSynthesis` if Sarvam TTS is unavailable, and supports a top-right **Voice replies: On/Off** toggle.
4. **DPDP Act 2023 Privacy-by-Design (`src/components/PrivacyPanel.tsx`)**
   - Zero database or server storage: audio, transcripts, chat history, and CNR numbers live only in browser tab memory and wipe immediately with **Clear my data**.

---

## 2. Scene-by-Scene Storyboard (`0:00 – 2:30`)

| Time | Screen / Visual | Action & UI Highlights | Audio (Voiceover + App Audio) |
| :--- | :--- | :--- | :--- |
| **0:00 – 0:20** | **Title Card + Logo Intro** (`#1F3A8A` navy backdrop) | Fade in `D:\Rithik\kyr-know-your-right\public\kyr-logo.png` in a crisp white rounded badge beside **"KYR — Know Your Right"**. Quick stat callouts from the pitch deck: *1.4B+ citizens, 5 languages, 0 stored data*. | **VO:** "Across India, millions of citizens face unpaid wages, tenant disputes, or court notices—yet laws and portals are locked behind English and legalese. Meet **KYR — Know Your Right**, a voice-first, privacy-first legal information assistant." |
| **0:20 – 0:45** | **Home Screen — Voice-First Hero** (`src/app/page.tsx`) | Show `http://localhost:3000` with the left sidebar (KYR logo, *New chat*, *Case status*, *Help*, *Clear my data*, *Privacy and about*), the central **Tap to speak** mic button with waveform bars, **Voice replies: On** pill, and the **Topic** selector. Switch language from **English** to **Hindi (`hi-IN`)** or **Tamil (`ta-IN`)** to show full UI localization (`src/lib/i18n.ts`). | **VO:** "Built for everyday citizens in five Indian languages—English, Hindi, Marathi, Tamil, and Bengali. There is no login and no signup. Just pick your language, choose a topic if you like, and tap the microphone." |
| **0:45 – 1:18** | **Live Voice Question & Spoken Reply** | Click the central mic button, show recording state, and ask: *"I have not been paid my salary for 3 months. What are my rights?"* Show Sarvam STT transcription → structured **Your rights** & **What you can do** response with bold highlights, topic action guide (official portal + document checklist), and **auto-spoken TTS reply** (`bulbul:v3`). Hover over the right-aligned user bubble to show the **Copy** and **Edit** icons, and click **Edit** briefly to show Claude-style inline re-ask. | **VO:** "KYR records 16-kilohertz audio, transcribes it with Sarvam AI, and responds in plain language—both on screen and aloud—with official portals and document checklists. Need to refine your question? Edit and re-run right from your message." |
| **1:18 – 1:42** | **Document Upload & Notice Explainer** | Click the paperclip icon (or drag & drop) `samples/sample-legal-notice.txt` or `samples/sample-court-summons.pdf` into the composer. Submit *"Explain this document"*. Show multimodal Gemini/Claude analysis breaking down the sender, amount owed, Payment of Wages Act reference, and response deadline. | **VO:** "Got a confusing legal notice or court summons? Upload a PDF, photo, or text file up to 5 megabytes. KYR extracts the key dates, legal sections, and next steps in simple words." |
| **1:42 – 2:05** | **Live eCourtsIndia Case Status** (`src/components/CaseStatusPanel.tsx`) | Click **Case status** in the sidebar. Show the 16-character CNR input (with its own **voice mic button**), check the session-only consent box, and load a case. Highlight court name, current stage, next hearing date, plain-language hearing prep, and the **Speak summary** button. | **VO:** "In the Case Status tab, citizens can type or speak a 16-character CNR number to fetch live court status and hearing prep via eCourtsIndia—without saving their case number anywhere." |
| **2:05 – 2:20** | **Help Helplines & DPDP Privacy** (`HelpPanel.tsx` & `PrivacyPanel.tsx`) | Click **Help** to show one-tap **Call / Copy** buttons for **NALSA 15100**, **112**, **181**, **1098**, and **1915**. Click **Privacy and about** to show DPDP Act 2023 compliance, then click **Clear my data** in the sidebar to wipe the session. | **VO:** "KYR provides legal information, not legal advice—so free legal aid via NALSA 15100 and emergency helplines are always one tap away. And with zero database storage, one click clears everything." |
| **2:20 – 2:30** | **Resilience, Launch & Closing Logo** | Overlay brief architecture & launch callouts from `KYR-Pitch-Deck.pdf` (Sarvam → Web Speech; Groq → Gemini → Claude → offline fallback; launch via DLSAs, NALSA PLVs, and CSCs). End on `D:\Rithik\kyr-know-your-right\public\kyr-logo.png` + **"KYR — Know Your Right | Legal clarity for every voice."** | **VO:** "With automatic AI and voice fallbacks, KYR stays reliable and low-cost—ready to scale through legal aid clinics and Common Service Centres across India. KYR: Know Your Right." |

---

## 3. Ready-to-Use Captions (`.srt` Format)

Save the block below as `demoVideo.srt` when generating subtitles or burning captions into the final MP4:

```srt
1
00:00:00,000 --> 00:00:08,500
Across India, millions of citizens face unpaid wages, tenant disputes, or court notices—yet laws and portals are locked behind English and legalese.

2
00:00:08,500 --> 00:00:20,000
Meet KYR — Know Your Right: a voice-first, privacy-first legal information assistant built for everyday Indian citizens.

3
00:00:20,000 --> 00:00:33,000
KYR supports five Indian languages: English, Hindi, Marathi, Tamil, and Bengali—with zero login and zero permanent data storage.

4
00:00:33,000 --> 00:00:45,000
Choose your language, optionally pick a legal topic, and simply tap the central microphone to speak your problem.

5
00:00:45,000 --> 00:01:02,000
KYR captures 16-kilohertz audio, transcribes it with Sarvam AI, and explains your rights and next steps in plain language—both on screen and aloud.

6
00:01:02,000 --> 00:01:18,000
Every reply includes official portals and document checklists, and you can edit or copy any previous question in one click.

7
00:01:18,000 --> 00:01:30,000
Received a legal notice or court summons? Upload a PDF, image, or text file up to 5 MB.

8
00:01:30,000 --> 00:01:42,000
KYR reads the document and highlights the key parties, statutory acts, and deadlines in simple terms.

9
00:01:42,000 --> 00:02:05,000
In Case Status, type or speak a 16-character CNR number to fetch live court details and hearing prep via eCourtsIndia—stored only in your browser tab.

10
00:02:05,000 --> 00:02:20,000
Free legal aid via NALSA 15100 and national helplines are one tap away, and "Clear my data" wipes your entire session under DPDP Act 2023 principles.

11
00:02:20,000 --> 00:02:30,000
With automatic voice and AI fallbacks, KYR is ready to scale via legal aid clinics and Common Service Centres. KYR — Know Your Right.
```

---

## 4. Pre-Recording Checklist

1. **Start the app cleanly:**
   ```powershell
   npm run dev
   ```
   Open `http://localhost:3000` in Chrome at `1920×1080` (100% zoom, bookmarks bar hidden for a clean frame).
2. **Prepare demo assets:**
   - **Logo for intro/outro:** `D:\Rithik\kyr-know-your-right\public\kyr-logo.png`
   - **Sample notice for Scene 4:** `D:\Rithik\kyr-know-your-right\samples\sample-legal-notice.txt` or `D:\Rithik\kyr-know-your-right\samples\sample-court-summons.pdf`
   - **Voice replies:** Ensure **Voice replies: On** is toggled in the top-right corner before recording Scene 3 so the TTS audio plays clearly.
3. **Verify fallback behavior (optional B-roll):** Even without paid API keys, browser Web Speech API + `demo-responses.ts` keep the demo functional.
