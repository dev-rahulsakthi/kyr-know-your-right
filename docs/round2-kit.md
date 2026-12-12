# Round 2 kit: turning the build into evidence

Investors score **evidence** over features. Tonight's goal: by the pitch, be able to say
**"N real people tried it, here's what they said, and [organisation] wants to pilot it."**

Order of work (most score per hour first):
1. Send the outreach messages (§1). It takes 15 minutes and replies can arrive overnight.
2. Run the 5-minute user test with 3–5 people (§3).
3. Put the numbers and quotes into the slides (§4, §5).

---

## 1. Outreach messages (copy, fill in the [brackets], send)

Send to people you or your team **already know** or can reach through a warm introduction: a relative at a cooperative bank, a college alumnus at a bank's fraud desk, an NGO doing digital-literacy work, a cyber-cell officer who spoke at your college. Short beats complete.

### a) Bank (cooperative bank, small finance bank, regional bank)

> Hi [Name], I'm [Your name] from [college/team]. We built **KYR**, a free voice app that helps cyber-fraud victims turn what they *say*, in Hindi, Marathi, Tamil, Bengali or English, into a ready complaint for 1930/cybercrime.gov.in and a dispute letter to their bank, in about a minute.
>
> Banks could send fraud-hit customers a link to it. Customers arrive at your fraud desk with complete details (UTR, beneficiary, timeline) and report sooner, which matters for RBI's 3-working-day liability rule.
>
> Would you be open to a 15-minute look, or to telling us whether a small pilot (just a link; no data shared with us) could interest your team? Demo: [link].

### b) NGO or digital-literacy organisation

> Hi [Name], we built **KYR**, a free voice-first helper for people who've just lost money to a scam. They speak in their own language and get a ready complaint, the 1930 alert, a bank letter and follow-up dates. It stores no data.
>
> Your volunteers help exactly these people. Could we run it with 3–5 of your beneficiaries or volunteers this week and hear what doesn't work? Demo: [link].

### c) Cyber-cell or police officer

> Sir/Madam, we built a free tool that helps cyber-fraud victims give complete details (UTR, scammer's UPI ID and phone, timeline, evidence) when they call 1930 or come to the station, in Hindi and other Indian languages. It doesn't file anything and stores no data. Could we show it to you for 10 minutes and hear what details your team most often finds missing? Demo: [link].

**What counts as a win tonight:** any written reply showing interest ("interesting, let's talk after the event", "send me details"). Screenshot it, **with permission**, for the slide.

---

## 2. Partner one-pager (attach or paste after a positive reply)

**KYR for banks: cyber-fraud victims who report on time and with complete details**

- **What it is:** a free web app; the victim speaks in their own language. KYR prepares the 1930/NCRP complaint, the dispute letter to the bank, an evidence checklist and follow-up dates.
- **How a partner uses it:** share a link, `https://[our-domain]/?tab=cyber&partner=[your-id]`. The victim sees "[Your bank] sent you here", and the bank letter is pre-addressed to you. No integration work needed.
- **What the bank gets:** disputes with the UTR, beneficiary, timeline and evidence already gathered; earlier reporting (KYR shows the RBI 3-working-day window); fewer repeat calls.
- **Privacy:** KYR has no database and stores no case data on its server. Saving on the device is opt-in. KYR never asks for an OTP, PIN or password.
- **What we measure for you (anonymous counts only):** visits from your link, complaints prepared, portal details copied, bank letters copied.
- **Pilot:** 4 weeks, one branch or one helpline team, free.

---

## 3. Five-minute user test (do it with 3–5 people tonight)

Ideal: someone who was scammed, or a family member of someone who was. Otherwise anyone over 40 who mostly uses an Indian language. Never use their real bank details: give them the story below.

1. **Consent (say it):** "I'm testing an app, not you. I won't record your name. Can I note your comments and quote you anonymously?"
2. **Task:** "Imagine yesterday someone called saying they're from your bank, and ₹25,000 went from your account to fraud99@okaxis. The UTR in your SMS is 412345678901. Use this app to get ready to report it." Hand over the phone with the language set to theirs.
3. **Measure:** start a timer when they first touch the app; stop it when they reach the Report step. Also note the "ready in N seconds" chip.
4. **Watch, don't help.** Note every place they hesitate.
5. **Ask 3 questions:**
   - "What would you have done without this?"
   - "What was confusing?"
   - "Would you send this to a family member who got scammed? Why or why not?"
6. **Write down one exact sentence they said** (the quote).

Record each person in this table:

| # | Age group / language | Voice or typing | Time to Report step | Got stuck at | Would share? | Quote |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |

**For the slide:** "We tested with N people. Median time to a ready complaint was X minutes; for comparison, [one person] estimated the portal would take them Y. N of N said they'd share it with family." Quote one sentence.

---

## 4. Slide: why us, and the ask

**Why us** (fill in honestly):
- [Team member]: [relevant skill or experience, e.g. built X, studied Y]
- [Personal connection to the problem, if true, e.g. "my uncle lost ₹40,000 to a fake KYC call and didn't know what a UTR was"]
- We shipped: voice in 5 languages, 93–96% measured accuracy, 0 invented details, a never-fail AI chain, about ₹2.6 per voice case.

**The ask / next 90 days:**
1. **2 partner pilots** (a bank and an NGO or cyber cell). Success = complaints prepared per week, and the share filed within 24 hours.
2. **Native-speaker review** of the Hindi, Marathi, Tamil and Bengali text and voices; more dialects in the test set.
3. **WhatsApp channel**, since many victims already live there.
4. From the jury: **introductions to a bank's fraud or operations team and to a state cyber cell.**

---

## 5. Funnel numbers (anonymous counts, for the slide after any real use)

Counters are on in `.env.local` (`KYR_COUNTERS=on`). They're daily totals only, with no content and nothing per person. Read them with the token in `.env.local`:

```bash
curl -s -H "Authorization: Bearer $KYR_STATS_TOKEN" http://localhost:3000/api/stats
```

| Counter | Means |
|---|---|
| `cyber_intake` | complaints prepared |
| `cyber_partner_visit` | arrivals through a partner link |
| `cyber_voice_guide` | voice question rounds started |
| `cyber_screenshot` | screenshots read |
| `cyber_portal_copy` | portal details copied (a proxy for "went on to file") |
| `cyber_letter_copy` | bank letters copied or downloaded |
| `cyber_share` | sent to family |
| `cyber_tracker_add` | follow-up references added |

**Note for hosting:** counters are written to a file (`data/counters`). On serverless hosts such as Vercel, files don't persist between requests. Use a host with a disk (Render, Railway, a VM), or treat the numbers from such a host as approximate.

Slide line: "In [N] hours of testing: X complaints prepared, Y copied to the portal, Z shared with family."
