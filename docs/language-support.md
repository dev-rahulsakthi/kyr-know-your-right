# Language Support Matrix (`sarvamai` SDK v1.1.23)

This document lists the languages supported by **both** Sarvam STT (`saaras:v3`, `SpeechToTextLanguage`) and Sarvam TTS (`bulbul:v3`, `TextToSpeechLanguage`) in the installed `sarvamai` package (`node_modules/sarvamai/dist/cjs/api/types/`).

| Code | Language | STT (`saaras:v3`) | TTS (`bulbul:v3`) | KYR Status | Translation Review |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `en-IN` | English (India) | Yes | Yes | Active | Reviewed |
| `hi-IN` | Hindi | Yes | Yes | Active | Draft |
| `mr-IN` | Marathi | Yes | Yes | Active | Draft |
| `ta-IN` | Tamil | Yes | Yes | Active | Draft |
| `bn-IN` | Bengali | Yes | Yes | Active | Draft |
| `te-IN` | Telugu | Yes | Yes | Enabled (Translation in progress) | `draft, machine-translated` |
| `kn-IN` | Kannada | Yes | Yes | Enabled (Translation in progress) | `draft, machine-translated` |
| `gu-IN` | Gujarati | Yes | Yes | Enabled (Translation in progress) | `draft, machine-translated` |
| `ml-IN` | Malayalam | Yes | Yes | SDK-supported, not yet enabled in UI | — |
| `od-IN` | Odia | Yes | Yes | SDK-supported, not yet enabled in UI | — |
| `pa-IN` | Punjabi | Yes | Yes | SDK-supported, not yet enabled in UI | — |

## Known Limitations

- **Emergency detector (`src/lib/safety.ts`)**: Native emergency phrase patterns are implemented for English, Hindi, Marathi, Tamil, and Bengali. For Telugu (`te-IN`), Kannada (`kn-IN`), and Gujarati (`gu-IN`), the detector currently falls back to English emergency patterns and the verified helpline card (`15100`, `112`, `181`, `1098`) until native emergency phrases are reviewed by native speakers.
- **Automatic voice detection (`src/lib/voice-language.ts`)**: Script detection covers Tamil (`\u0B80-\u0BFF`), Bengali (`\u0980-\u09FF`), Telugu (`\u0C00-\u0C7F`), Kannada (`\u0C80-\u0CFF`), Gujarati (`\u0A80-\u0AFF`), Devanagari (`hi-IN` / `mr-IN` via Sarvam tie-breaker), and Latin (`en-IN`). Unsupported SDK codes fall back to `hi-IN`.
