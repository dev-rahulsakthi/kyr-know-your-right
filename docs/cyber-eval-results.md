# Cyber Fraud Evaluation Results

- **Stories evaluated**: 30 synthetic stories (5 languages + Hinglish)
- **Invented identifiers (live)**: 0
- **Invented identifiers (regex-only)**: 0
- **Median latency (live)**: 7789 ms
- **Median latency (regex-only)**: 0 ms

## Accuracy Table

| Field | Live Route | Regex-Only Baseline |
|---|---|---|
| Fraud type | 19/30 | 21/30 |
| Amount | 20/30 | 29/30 |
| UTR | 3/9 | 9/9 |
| UPI ID | 6/11 | 11/11 |
| Phone | 7/13 | 13/13 |

## Cost Inputs (`docs/cost-inputs.json`)

| Component | Configured Price |
|---|---|
| Sarvam STT (per min) | price missing |
| Sarvam TTS (per 1k chars) | price missing |
| LLM Input (per 1k tokens) | price missing |
| LLM Output (per 1k tokens) | price missing |
