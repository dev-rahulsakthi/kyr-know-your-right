# On-Device Wake-Word Setup (Picovoice Porcupine)

By default, KYR uses browser speech recognition (`webkitSpeechRecognition` in Chrome/Edge) for `"Hey Kural"` when hands-free mode is turned on. If you want `"Hey Kural"` to run completely on-device without browser speech servers, you can optionally configure Picovoice Porcupine Web.

## Required Environment Variable

Set the following in `.env` (never commit real keys):

- `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` — Your Picovoice Console access key.

## Required Model Files

Place these two files in `public/picovoice/` (only the exact file names below are loaded by `src/lib/wake-engine.ts`):

1. `public/picovoice/porcupine_params.pv` — Base Porcupine English parameter file from the Picovoice SDK.
2. `public/picovoice/hey-kural.ppn` — Custom `"Hey Kural"` wake-word keyword file trained for WebAssembly (`.ppn`).

## Fallback Behavior

If `NEXT_PUBLIC_PICOVOICE_ACCESS_KEY` is unset or either file is missing from `public/picovoice/`, KYR automatically falls back to browser speech recognition when supported, or disables hands-free mode with a clear notice in Settings.
