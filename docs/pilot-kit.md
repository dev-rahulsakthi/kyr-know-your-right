# KYR Pilot Kit (DLSAs, NALSA PLVs, and Common Service Centres)

## 1. Pre-Deployment Checklist

1. **Environment & Secrets**: Configure `SARVAM_API_KEY`, at least one AI provider key (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`), and optionally `ECOURTS_API_KEY` in `.env` (never commit `.env`).
2. **Preflight Check**: Run `npm run preflight` against the running server (or `KYR_BASE_URL=https://... npm run preflight`) to verify `/api/health?deep=1` before opening a clinic session.
3. **Optional Aggregate Counters**: To count anonymous daily usage without storing any personal data, set `KYR_COUNTERS=on`, `KYR_STATS_TOKEN=<strong-random-token>`, and optionally `KYR_COUNTERS_DIR`. Query `GET /api/stats` with `Authorization: Bearer <token>`.
4. **Tablet / Kiosk PWA Setup**: Open KYR in Chrome/Edge on the clinic tablet and tap **Install app** so the shell and `/offline.html` helpline card work even when mobile data drops.

## 2. Clinic Operator Protocol

- **Information Only**: Remind every citizen that KYR gives general legal information, not legal advice. For legal advice or representation, connect them to a DLSA/NALSA panel lawyer (`15100`).
- **Emergency First**: If someone reports immediate physical danger, domestic violence, or a child at risk, stop and call **112** (Emergency), **181** (Women), or **1098** (Childline) immediately.
- **Privacy**: Do not enter real names or 16-digit CNRs into shared demo screens unless the citizen explicitly consents, and tap **Clear my data** between citizens.

## 3. Citizen Consent Scripts (5 Languages — `draft`)

> **Status:** `draft` — pending review by legal aid lawyers and native speakers before formal clinic distribution.

- **English (`en-IN`, draft)**: "This tool gives general legal information, not legal advice. Your voice and question are sent to external AI and speech services to answer you, and are not saved by KYR. Do you want to continue?"
- **Hindi (`hi-IN`, draft)**: "यह टूल केवल सामान्य कानूनी जानकारी देता है, कानूनी सलाह नहीं। उत्तर देने के लिए आपकी आवाज़ और सवाल बाहरी AI और स्पीच सेवाओं को भेजे जाते हैं, और KYR इन्हें सेव नहीं करता। क्या आप आगे बढ़ना चाहते हैं?"
- **Marathi (`mr-IN`, draft)**: "हे साधन फक्त सामान्य कायदेशीर माहिती देते, कायदेशीर सल्ला नाही. उत्तर देण्यासाठी तुमचा आवाज आणि प्रश्न बाहेरील AI आणि स्पीच सेवांकडे पाठवले जातात, आणि KYR ते जतन करत नाही. तुम्हाला पुढे जायचे आहे का?"
- **Tamil (`ta-IN`, draft)**: "இந்தக் கருவி பொதுவான சட்டத் தகவலை மட்டுமே தருகிறது, சட்ட ஆலோசனை அல்ல. பதிலளிக்க உங்கள் குரலும் கேள்வியும் வெளிப்புற AI மற்றும் பேச்சுச் சேவைகளுக்கு அனுப்பப்படும்; KYR எதையும் சேமிப்பதில்லை. தொடர விரும்புகிறீர்களா?"
- **Bengali (`bn-IN`, draft)**: "এই টুলটি কেবল সাধারণ আইনি তথ্য দেয়, আইনি পরামর্শ নয়। উত্তর দেওয়ার জন্য আপনার কথা ও প্রশ্ন বাইরের AI এবং স্পিচ পরিষেবায় পাঠানো হয়, এবং KYR এগুলো সংরক্ষণ করে না। আপনি কি এগিয়ে যেতে চান?"
