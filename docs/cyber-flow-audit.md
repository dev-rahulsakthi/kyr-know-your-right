# Cyber Fraud Help — Voice Flow Audit

Audit of every place the Cyber fraud help voice flow in `src/features/cyber/CyberFraudPanel.tsx`, `src/lib/audio-recorder.ts`, `src/lib/speech-client.ts`, and `src/app/page.tsx` can stall, disconnect, or end silently.

| # | Break Point | File & Line | Cause | Planned Fix (Step 2–3) |
|---|---|---|---|---|
| 1 | `fetch("/api/stt")` has no timeout or `AbortController` | `src/features/cyber/CyberFraudPanel.tsx:298` | Slow/stalled STT request blocks `transcribing` indefinitely | 15 s `AbortController` timeout + state watchdog + browser speech fallback |
| 2 | `fetch("/api/cyber")` has no timeout or `AbortController` | `src/features/cyber/CyberFraudPanel.tsx:418` | Hanging AI intake request leaves UI in `loading` forever | 25 s `AbortController` timeout + fallback to Stage A regex draft |
| 3 | `await onSpeakText(text)` has no timeout | `src/features/cyber/CyberFraudPanel.tsx:285` | Blocked/hung TTS blocks `say()` and stalls `runGuide` | 60 s playback watchdog (20 s welcome) + `"Tap to hear"` fallback |
| 4 | `captureOnce()` promise can hang forever | `src/features/cyber/CyberFraudPanel.tsx:307-392` | If `startBrowserSpeechRecognition` or `startWavRecording` never fires `onResult`/`onError`/`onVadStop`, promise never resolves | State watchdog (`90 s` story / `20 s` answer) + guaranteed `AbortController` cleanup |
| 5 | `transcribeBlob` and `requestIntake` swallow errors | `src/features/cyber/CyberFraudPanel.tsx:302, 431` | `catch` returns generic `false`/`null`, hiding `429`, `5xx`, and `offline` | Classify error codes (`OFFLINE`, `RATE_LIMITED`, `TIMEOUT`, `SERVER_ERROR`) and map to 5-language response table |
| 6 | `say()` swallows TTS / autoplay errors silently | `src/features/cyber/CyberFraudPanel.tsx:286` | User sees no spoken or written notice when audio is blocked | Surface written text in `aria-live` + `"Tap to hear"` button |
| 7 | Missing `pauseHandsFree` / `resumeHandsFree` pairing | `src/features/cyber/CyberFraudPanel.tsx:473, 588-602, 875-880` | `analyse` speaks without pausing hands-free; `runGuide` skips `pauseHandsFree` when `questions.length === 0`; double pause in `handleOrbTap` | Centralize paired `pauseHandsFree` on listening/speaking entry and `resumeHandsFree` in `finally` on every exit/unmount |
| 8 | Empty transcript ends flow silently | `src/features/cyber/CyberFraudPanel.tsx:459, 888` | `confirmCriticalDetails` and `handleOrbTap` return without feedback when `reply`/`heard` is `""` | Spoken + written `"Nothing heard"` prompt with 8 s idle prompt and 2 retries |
| 9 | Step change, language change, or unmount leaves stale async work | `src/features/cyber/CyberFraudPanel.tsx:279, 577` | `runGuide` / `requestIntake` can update state after unmount or manual step/language switch | Track `runId` + `AbortController` cancelled on exit, unmount, step, or language change |
| 10 | Double taps & rapid `next`/`back` commands | `src/features/cyber/CyberFraudPanel.tsx:862, 770` | Overlapping `handleOrbTap` / `goToStep` calls race | Debounce taps/commands and ignore stale `runId` |
| 11 | No `visibilitychange` or `online`/`offline` handling | `src/features/cyber/CyberFraudPanel.tsx` | Tab switch / screen lock or network drop stalls mid-flight | Transition to `PAUSED` on `visibilitychange: hidden`; auto-retry with `2, 4, 8, 16 s` backoff when back online |
