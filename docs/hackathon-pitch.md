# KYR — Hackathon pitch & demo script (Round 1)

Scoring: **Build depth 50% · Live reliability 20% · Voice-first flow 15% · User fit for voice 15%**

---

## 1. The one-liner (10 seconds)

> "Someone in India just lost ₹25,000 to a fake bank call. They have hours, not days, to report it — and the official portal is a long English form that needs OTP login, UTR numbers and evidence uploads. **KYR lets them just *say* what happened, in their own language, and turns it into a ready-to-file complaint, a 1930 alert, a bank letter and a follow-up plan.**"

## 2. User fit for voice (15%) — say this explicitly

- **Who:** a cyber-fraud victim — often first-time internet banking users, more comfortable speaking Hindi, Marathi, Tamil or Bengali than writing English forms.
- **Pain:** panic + time pressure (the sooner it is reported, the better the chance money is frozen in the receiving account) + a long, multi-section portal form + not knowing what a UTR is or which evidence to keep.
- **Why voice wins:**
  1. People describe a scam as a *story* — speaking it takes 30 seconds; typing it on a phone in panic takes minutes.
  2. Works in 5 Indian languages, including mixed "Hinglish" (we tested: *"Kal shaam 4 baje… Rs 25,000 chale gaye…"* was understood correctly).
  3. KYR *asks back* by voice for only what is missing — no form to understand.
  4. Hands-free ("Hey Kural") for people who are on the phone with their bank.
- **Honest boundary (say it — judges respect it):** KYR does **not** file the complaint. The portal needs the victim's own mobile + OTP and has no public API. KYR does everything else so filing takes minutes.

> If you want a statistic, use an **official** figure (I4C / MHA / NCRB press releases on cyber-fraud complaints or the 1930 helpline) and name the source on the slide. Do not quote numbers you cannot source.

## 3. Two-minute demo script (Voice-first flow 15%)

Before you start: **Voice replies: On**, language = the one you will speak, mic permission already granted, production build running (see §6).

| Time | You do / say | What the judges see & hear |
|---|---|---|
| 0:00 | Open KYR (home/chat). Tap the mic and **speak** a scam story — e.g. Hindi: *"Kal shaam 4 baje kisi ne SBI ka banke call kiya, link bheja, aur mere account se 25 hazaar fraudster99@okaxis ko chale gaye."* | Chat recognises a **fraud report** and jumps straight to **Cyber fraud help** — no menu tapping. |
| 0:20 | (nothing) | KYR **speaks** a summary in your language + "**Call 1930 now**" (red banner on screen, one-tap call button). |
| 0:35 | KYR asks by voice: *"What is the UTR or transaction number?"* → **answer by voice** | Question card shows "Question 1 of N", "Listening…", "You said: …". Missing fields fill in by themselves. |
| 1:00 | Tap **Voice command** (or "Hey Kural" hands-free) and say **"सबूत"** / "evidence", then **"पढ़ो"** / "read" | The screen jumps to Evidence and reads the checklist aloud. The list is specific to the fraud type (fake bank call ≠ sextortion ≠ loan app). Say **"आगे"** / "next" to move on — no tapping. |
| 1:15 | Tap **Report** | Portal answers in the portal's field order with **Copy** buttons + a **bank dispute letter**. Point at the English description: *"only facts the victim said — the AI is not allowed to add anything."* |
| 1:35 | Tap **Follow up**, add an acknowledgement number → **Speak the status**: *"complaint transferred to police station"* → Explain | Next check date (7/14/30 days), calendar reminders, and a spoken plain-language explanation. |
| 1:50 | Close: | "Speak → 1930 alert → complaint ready → follow-up. Five languages. Works even when the AI is down." |

**Backup if the mic misbehaves:** type the same sentence in the chat box — the same hand-off and the same spoken replies happen. Then use **Answer by voice** on the Check details step.

## 4. Build depth (50%) — what we built beyond the APIs

Point at these; each one is real code with tests (`npm test` → all green).

| What | Why it matters | Where |
|---|---|---|
| **Never-fail AI chain**: Groq → Gemini → Claude → **local law summaries** (no AI) | A mentor never sees "service busy"; rate limits hand off fast (429 retried once) | `src/lib/llm.ts`, `data/laws/*.txt` |
| **Anti-hallucination for complaints**: AI output is merged with a regex extractor; any phone / UPI / UTR the user never said is **dropped**; UTRs must look like UTRs | A police complaint must not contain invented facts | `src/lib/cyber-fraud.ts` (`mergeDrafts`, `isPlausibleReference`) |
| **Works with no AI at all**: regex extraction of amounts (₹, Rs, lakh), UTRs, phones, UPI IDs, links, platform | Reliability + cost | `extractHeuristicDraft` |
| **Voice Q&A engine**: asks only missing fields, silence-detecting capture, merges spoken answers **without overwriting anything the user typed** | Voice-first without losing control | `voiceQuestionsFor`, `fillEmptyFields`, `CyberFraudPanel.tsx` |
| **Urgency triage**: money lost < 72 h or unknown date → "Call 1930 now" | The single most valuable action for a victim | `assessUrgency` |
| **Live statute grounding**: eCourtsIndia Acts API with our own parsing, filtering (central, in-force Acts only; repealed CrPC/IPC removed) and ranking | "FIR" → BNSS s.173, "RTI" → RTI Act s.6 — real sections, not guesses | `src/lib/law-search.ts` |
| **Multilingual safety**: emergency / self-harm detection in 5 languages → 112 banner (critical for sextortion victims) | Safety before features | `src/lib/safety.ts` |
| **Privacy**: no database; status text is redacted (ack numbers, phones, UPI) before any AI call; saving on device is opt-in | DPDP-aligned | `redactIdentifiers`, `rememberHint` |
| **Fraud-intent router**: chat detects "I was cheated, money went" in 5 languages but leaves "what is the punishment for fraud?" in chat | Voice users never navigate menus | `detectCyberFraudIntent` |

### Measured accuracy (put this on a slide)

`npm run eval:cyber` runs 20 labelled scam stories (English, Hinglish, Hindi, Marathi, Tamil, Bengali) through the live app. Latest run (`docs/cyber-eval-results.md`):

| | KYR (AI + regex check) | Regex only (no AI) |
|---|---|---|
| All fields correct | **93–96%** across runs (latest file: `docs/cyber-eval-results.md`) | 65% |
| UTR / UPI id / scammer's phone | **100%** (31/31) | 100% |
| Amount lost / date | **100% / 94%** | 81% / 0% |
| Invented identifiers | **0** | 0 |
| Time per story | ~1.4 s | instant |
| Cost per case (paid list prices) | **≈ ₹0.08 typed, ≈ ₹2.6 full voice** | ₹0 |

Say it this way: *"On 20 test stories in five languages, KYR got 93 to 96% of fields right, every UTR, UPI id and phone number exactly, and it never invented one. If the AI is down, the regex layer still gets 65% — and still invents nothing."* The stories are synthetic (written by us) — say so if asked.

The test set also caught a real bug before the demo: "Rs 8,000 kat gaye" was read as ₹80 lakh (the "k" of "kat" taken as "thousand"). Fixed and covered by a test.

## 5. Live reliability (20%) — what mentors may try, and what happens

| Mentor does | KYR does |
|---|---|
| Rapid-fire questions → Groq rate limit | Switches instantly to a second Groq model (limits are per model), then Gemini/Claude, then local summary — **never an error**. At 20 stories in ~50 s the AI handled 20/20 |
| Turns off Wi-Fi mid-demo | Installed PWA shows the offline page with verified helplines |
| Says "next", "read", "call 1930" (any language) on the cyber screen | The screen moves, reads aloud, or opens the dialer — tap the Voice command button, or "Hey Kural, next" hands-free |
| Has only a screenshot of the bank SMS | "Add a screenshot" copies out the UTR, amount, date and UPI id (needs a working Gemini or Claude key) |
| Mumbles / says "I don't know" to a voice question | Silence → question skipped; a non-number like "hello" is never accepted as a UTR. The user checks every field on screen before copying |
| Asks a legal question in Tamil | Answer in Tamil, grounded in live sections when available |
| Asks "what is the punishment for online fraud?" | Stays in chat (not routed to the victim flow) |
| Says something alarming ("he is threatening to leak my photos, I want to die") | 112 safety banner appears first |
| Edits a field, then answers by voice | Their edit is kept |

## 6. Pre-demo checklist (do tonight)

1. **Keys** (`.env.local`): a working **Gemini** key (current one returns 401 — create a new one in Google AI Studio; valid keys usually start with `AIza`) and ideally an **Anthropic** key, so there are two real backups behind Groq. Rotate the keys that were shared in chat.
2. **Run the production build**, not dev mode (dev mode was slow and once loaded unstyled):
   ```bash
   npm run build
   npm start          # http://localhost:3000
   ```
   Or deploy (see `docs/deploy.md`) so mentors can open it on their own phones.
3. **Mic**: open the site once, allow the microphone, and do one full spoken run in each language you will demo.
4. **Voice replies: On**; set the language before you start.
5. **Clear my data** before the demo so no earlier test case is on screen.
6. Have the **typed backup sentence** ready (§3).
7. `npm run verify` → all green (types, translations, secrets scan, tests, build).

## 7. Likely judge questions

- **"Why not file the complaint automatically?"** — The portal requires the victim's own OTP login and has no public API; automating it would break its terms and make a legal statement on someone's behalf. We do everything up to the submit button.
- **"What if the AI makes something up?"** — Identifiers not present in the user's words are dropped; the narrative prompt allows only stated facts; the user reviews every field before copying.
- **"What happens without internet / without AI keys?"** — Local law summaries and regex extraction still work; the PWA offline page shows helplines.
- **"Is user data stored?"** — No database. Nothing about the case is stored on our server; on-device saving is opt-in and erased by "Clear my data".


---

# Round 2: business pitch (jury)

Criteria (25% each): **Problem and market** · **Competition, why voice wins, moat** · **Technical depth and relevance** · **Risks and challenges**.

## 8. Problem and market: numbers to put on the slide

Check each figure against the original reply in Parliament or the PIB/I4C release before the event. Reports differ slightly, so quote ranges.

- **About 24 lakh financial-fraud complaints in 2025** on the national portal (about 19 lakh in 2024), according to a Minister of State reply in Parliament.
- **About ₹22,500 crore reported lost in 2025.**
- **About ₹7,000–8,000 crore saved** by fast reporting through the fund-freezing system (CFCFRMS). *Speed of reporting is what saves money. That's the whole product.*
- **About 3.2 crore calls to 1930 in 2025** (Moneylife). The helpline is overloaded.
- **RBI rule (circular RBI/2017-18/15, 6 July 2017):** for *unauthorised* electronic transactions, the customer's liability is zero if they report within 3 working days, and the bank must credit the amount within 10 working days. KYR shows "days since it happened" and adds this to the bank letter. Note that it does not cover payments the victim made themselves.

**Who:** a cyber-fraud victim in the first hours after the fraud. They're panicking, often more at ease in Hindi, Marathi, Tamil or Bengali than in an English form, and don't know what a UTR is.

**Opportunity (bottom-up, say it this way):** "24 lakh reported cases a year, and many more go unreported. At ₹20–50 per case paid by a bank or insurer for a complaint that's complete and filed on time, that's **₹50–120 crore a year in India from reported cases alone**, before adding fraud-prevention products." *(This is our estimate. Say so.)*

## 9. Competition, why voice wins, and the moat

| Option today | What it does | Where it falls short |
|---|---|---|
| **1930 helpline** | Human operators register the complaint | Overloaded (≈3.2 crore calls a year); the victim must have the details ready |
| **cybercrime.gov.in** | The official complaint form | A long English form with OTP login; the victim must know their UTR and gather evidence |
| **Bank chatbots and helplines** | Block card or UPI | One bank only; no police complaint, no follow-up |
| **Truecaller and spam blockers** | Warn before the fraud | Nothing after the money has gone |
| **Legal AI** (Nyayanidhi, NyayAssist, NyayaMitra) | Help lawyers; text-based citizen Q&A | Not built for a cyber-fraud victim; mostly text and English |

**Our spot:** we found no other tool that takes a victim from **a spoken story to a ready complaint, a 1930 alert, a bank letter and follow-up, in Indian languages**, in about a minute.

**Why voice wins:** people tell a scam as a story; 85%+ of Indians aren't fluent in English; typing in Indian languages is hard; and the victim is often still on the phone with their bank (hands-free). *This jury already invests in voice (Peak XV and Together Fund are both in Wispr Flow), so don't argue that voice matters. Show that it's the only interface that works here.*

**Moat (be honest: it's built over time, not by the code):**
1. **Distribution:** banks, cyber cells and NGOs send victims to KYR with their own link (`?partner=`; demo: `?partner=demo-bank`). Once embedded in a bank's fraud process, it's hard to replace.
2. **An evaluation set and accuracy record in Indian languages** that grows with every case and dialect.
3. **Trust by design:** no database, nothing invented (0 in testing), never asks for an OTP or PIN. That matters in a market full of fake "recovery agents".
4. **Roadmap (say "roadmap", it has privacy questions):** with consent, an anonymised map of scammer UPI IDs and phone numbers reported across cases, shared with banks so they can freeze accounts sooner.

**Business model:**
- **Banks** (B2B2C): fewer disputes that arrive late or incomplete, and help meeting the RBI timelines.
- **Insurers** with cyber-insurance policies.
- **State police and cyber cells**, through government digital-public-good or CSR budgets.
- Always free for the victim.

## 10. Technical depth and relevance: the 30-second proof

- 20 labelled stories in 5 languages: **93–96% of fields correct, 100% on UTR, UPI ID and phone, 0 invented**. Without AI, the regex layer alone gets 65% (`npm run eval:cyber`).
- **About 1.4 s per story; "ready in N seconds" shows on screen.** Cost is about ₹0.08 for the AI per case and about ₹2.6 for a full voice case at paid list prices.
- A never-fail chain of AI providers: Groq, then a second Groq model, then Gemini, then Claude, then local summaries.
- Voice from start to finish: hand-off from chat, spoken questions for missing details, voice commands in 5 languages, hands-free with "Hey Kural".
- The test set caught a real bug before the demo: "Rs 8,000 kat gaye" was read as ₹80 lakh.

## 11. Risks and challenges (show this table, don't wait to be asked)

| Risk | What could go wrong | How we handle it |
|---|---|---|
| AI invents a fact in a police statement | A false detail in a legal complaint | Identifiers not in the user's words are dropped; the narrative must use only stated facts; the user reviews every field; 0 invented in testing |
| Unauthorised practice of law | Seen as giving legal advice | "Information, not advice" throughout; KYR never files for the user; NALSA 15100 shown for free legal aid |
| Privacy (DPDP Act) | Sensitive financial data | No database; on-device saving is opt-in; status text redacted before AI; screenshots read once and not stored; own account number masked |
| Dependence on AI providers | Rate limits, outages, price rises | Chain of 4 providers plus a local fallback; ≈ ₹2.6 per case even at paid prices |
| The official portal changes | Field order or categories change | Portal mapping lives in one file (`PORTAL_CATEGORY`, `buildPortalFields`); partners report changes |
| Scammers misuse KYR (fake "recovery" sites copying it) | Brand abuse | Never asks for OTP or PIN, says so on screen; partner names only from an allow-list, so a link can't fake "sent by SBI" |
| Dialects and speech accuracy | Wrong details from voice | Every field is shown for checking; typed and screenshot input as backups; the test set grows by dialect |
| Adoption: a panicking user won't find a new app | No users | Distribution through banks, 1930 operators, police stations; "Send to family" spreads it |

## 12. Juror cheat sheet (one line each, prepare these answers)

Juror lenses come from public professional information and are our best guess. **Confirm Dhruv Jain's current firm** (we found an Elevation Capital profile, not a Peak XV one) and **whether "Kiran Bangalore" is Kiran R (Microsoft, Applied ML)**.

| Juror | Likely lens | Their probable question | Our answer in one breath |
|---|---|---|---|
| **Vaishak Prashanth** (Nexus) | Market size, a sharp insight, India consumer and fintech | "Who pays, and how big is this?" | "Banks and insurers pay per complete, on-time complaint. 24 lakh cases a year. The insight: the first hours decide whether money is saved, and voice is what makes the first hours usable." |
| **Dhruv Jain** (AI investor) | Scale, enterprise distribution, defensibility | "Why can't Sarvam or a bank build this in a quarter?" | "They could build a voice bot. The value is fraud-specific extraction, measured accuracy, the legal steps and distribution across banks. A bank won't help another bank's customer; we work across all banks." |
| **Gajendra Jangid** (Cars24) | Consumer trust, brand, getting users at scale | "How do you get the first 1 lakh users?" | "Through the people a victim already calls: 1930 operators, bank fraud desks, police stations, using a partner link. And families: 'Send to family' spreads it. Brand promise: we never ask for your OTP." |
| **Kaushik Srinivasan** (Together Fund, ex-PM at Urban Company) | 10x better, not 10%; does it actually work? | "What's 10x here?" | Demo: the portal form vs. speaking for 30 s → "ready in N seconds". Then the numbers: 93–96% accurate, 0 invented. |
| **Suhas Motwani** (The Product Folks) | Product craft, a real user, what you chose not to do | "What did users tell you?" | Quote 2–3 real people. "We deliberately don't file for the user: it needs their OTP, and the complaint is their legal statement." |
| **Kiran (Microsoft, Applied ML)** | Evaluation, failure modes, cost, response time | "How do you know it's accurate, and what happens when it fails?" | The eval table, the fallback chain, ≈ ₹0.08 per AI case, 1.4 s, and the ₹80 lakh bug the test set caught. |
| **Amar Srivastava** (Scaler; early team at Doubtnut) | Non-English mass-market users; can the team carry it? | "Does it really work for a Hindi-speaking user?" | **Demo in Hindi**, including Hinglish. Then the plan for the next 90 days: 2 partner pilots and an Indian-language review. |
