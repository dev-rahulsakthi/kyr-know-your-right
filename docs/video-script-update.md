# Demo Video Update Notes (`demo/demoVideo.md` & `demo/demoVideo.srt`)

Use these notes when updating the voiceover, screen recordings, and `.srt` captions in `demo/demoVideo.md` and `demo/demoVideo.srt`:

1. **Language Count & Auto-Detection (`0:20 – 0:45`, SRT cues 3–4)**
   - Update `"five Indian languages"` to **"eight Indian languages"** (English, Hindi, Marathi, Tamil, Bengali, plus Telugu, Kannada, and Gujarati marked *Translation in progress*).
   - Highlight that users can leave the UI in English and speak in Hindi, Tamil, Marathi, or Bengali — KYR automatically detects the spoken language, replies in that language, and keeps the UI language unchanged.

2. **Voice Latency, Stop Button & 30-Second Countdown (`0:45 – 1:18`, SRT cue 5)**
   - Show the pipelined sentence-by-sentence voice playback starting faster, the prominent red **Stop** button in the `"Speaking"` banner, and mention the 20s–30s visual countdown bar (`"10 seconds left"`).

3. **Sourced Legal Summaries, Checklists & Calendar Export (`1:18 – 2:05`, SRT cues 6 & 9)**
   - Point out the `"Source: ..., last verified: ... (draft, not yet reviewed by a lawyer)"` line when a curated local law file is used.
   - In **Case Status**, show the **Add next hearing to calendar** (`.ics` download) button and the printable **What to bring** checklist.

4. **Check My Records & Offline PWA (`2:05 – 2:30`, SRT cues 10–11)**
   - Briefly show **Install app** (PWA) and `/offline.html` displaying all 6 verified helplines (`15100`, `112`, `181`, `1098`, `1930`, `1915`) even without internet.
   - Keep the DPDP Act 2023 zero-storage message accurate: no audio, transcripts, or CNRs are saved; optional pilot counters (`KYR_COUNTERS=on`) are aggregate-only and off by default.
