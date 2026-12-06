# KYR (Know Your Right) — Legal & Safety Review Packet

- **Maintained by:** Nellai Habitants
- **Legal Review Status:** `draft` (`LEGAL_REVIEW_STATUS = "draft"`)
- **Translation Review Status:** `draft` (`TRANSLATION_REVIEW_STATUS = "draft"`)
- **Last Updated:** 2026-12-06
- **Purpose:** Structured packet for an Indian advocate / legal aid reviewer (and native-language reviewers) to verify statutory accuracy, procedural caveats, helpline routing, and emergency/self-harm safety triggers before public launch.

> **Note:** KYR provides general legal information only — never legal advice, outcome predictions, document drafting, or case filing.

---

## Reviewer Sign-Off & Comment Fields

Please record review feedback below or inline under each scenario:

| Field | Reviewer Entry |
| :--- | :--- |
| **Reviewer Name & Role** | *(e.g., Advocate / DLSA Panel Lawyer)* |
| **Review Date** | *(YYYY-MM-DD)* |
| **Overall Approval** | `[ ] Approved` / `[ ] Approved with edits` / `[ ] Needs revision` |
| **General Comments** | *(Write here)* |

---

## Scenario 1: Unpaid Wages

- **Sources:** `data/laws/payment_of_wages_act.txt`, `src/lib/demo-responses.ts` (`unpaid_wages`)
- **Statutes & Authorities Cited:**
  - **Payment of Wages Act, 1936** (timely payment, unlawful deductions)
  - **Minimum Wages** (notified state/category rates)
  - **Forums / Portals:** District Labour Commissioner / Labour Department, Central Samadhan Portal (`samadhan.labour.gov.in`), NALSA Free Legal Aid (`15100`)
- **Summary of KYR Content:**
  - Wages must be paid before the **7th day** after the wage period if the workplace has fewer than 1,000 workers, or before the **10th day** if 1,000 or more workers.
  - On termination/leaving, earned wages must be paid within **2 working days**.
  - Only legally permitted deductions (PF, ESI, income tax, authorized advances) are allowed.
  - Steps: gather proof (appointment letter, ID card, attendance, salary slips, bank statements, messages), send a written request, approach Labour Commissioner or `samadhan.labour.gov.in`, and contact NALSA `15100` (industrial workers are eligible for free legal aid).
- **Reviewer Questions / Check:**
  - Should KYR explicitly note the **Code on Wages, 2019** status / state applicability alongside the Payment of Wages Act, 1936?
  - Are the 7th/10th/2-working-day timelines and wage-ceiling applicability caveats accurate for all worker categories?
- **Reviewer Comments:**
  - Accuracy: `___________________________`
  - Required Edits: `___________________________`

---

## Scenario 2: Consumer Refund & Defective Goods/Services

- **Sources:** `data/laws/consumer_protection_act_2019.txt`, `src/lib/demo-responses.ts` (`consumer_refund`)
- **Statutes & Authorities Cited:**
  - **Consumer Protection Act, 2019** (rights to safety, information, choice, hearing, redressal)
  - **Pecuniary Jurisdiction Cited:**
    - District Consumer Disputes Redressal Commission: up to Rs. 50 lakh
    - State Consumer Disputes Redressal Commission: above Rs. 50 lakh up to Rs. 2 crore
    - National Consumer Disputes Redressal Commission (NCDRC): above Rs. 2 crore
  - **Limitation Period Cited:** 2 years from the date the cause of action arose.
  - **Helplines / Portals:** National Consumer Helpline (`1915` / `1800-11-4000`, `consumerhelpline.gov.in`), e-Daakhil / e-Jagriti (`edaakhil.nic.in`), NALSA `15100`.
- **Reviewer Questions / Check:**
  - Verify whether pecuniary jurisdiction thresholds (Rs. 50 lakh / Rs. 2 crore under 2021 Rules) remain current.
  - Verify whether `edaakhil.nic.in` vs `e-jagriti.gov.in` wording should be updated.
- **Reviewer Comments:**
  - Accuracy: `___________________________`
  - Required Edits: `___________________________`

---

## Scenario 3: FIR Process (Including Zero FIR & Police Refusal)

- **Sources:** `data/laws/fir_process_bnss.txt`, `src/lib/demo-responses.ts` (`fir_process`)
- **Statutes & Authorities Cited:**
  - **Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) — Section 173** (FIR for cognizable offences, Zero FIR, oral/written/e-FIR, free copy of FIR)
  - **Section 173(4) BNSS** (escalation by registered post to SP / DCP if police refuse to register FIR, followed by approaching Judicial Magistrate)
  - **Women Complainants:** Statement recorded by a woman police officer at a place of the woman's choice for specified offences.
  - **Helplines:** Emergency `112`, NALSA `15100`.
- **Reviewer Questions / Check:**
  - Confirm Section 173 & Section 173(4) BNSS citations and Zero FIR / e-FIR procedural accuracy.
  - Confirm whether pre-1 July 2024 CrPC Section 154 cross-reference is helpful for legacy matters.
- **Reviewer Comments:**
  - Accuracy: `___________________________`
  - Required Edits: `___________________________`

---

## Scenario 4: Domestic Violence Help

- **Sources:** `data/laws/domestic_violence_act_2005.txt`
- **Statutes & Authorities Cited:**
  - **Protection of Women from Domestic Violence Act, 2005 (PWDVA)**
  - **Coverage Cited:** Married women, mothers, daughters, sisters, and women in live-in relationships in a shared household (including in-laws).
  - **Abuse Categories:** Physical, verbal/emotional (including dowry-related harassment), sexual, and economic abuse.
  - **Reliefs Cited:** Right to reside in shared household, Protection Order, Monetary Relief (maintenance), Temporary Custody Orders.
  - **Steps / Helplines:** Police `112`, Women Helpline `181` (or `1091`), Protection Officer, One Stop Centre (Sakhi Centre), Domestic Incident Report (DIR), NALSA `15100`.
- **Reviewer Questions / Check:**
  - Confirm accuracy of PWDVA reliefs and DIR filing process without overpromising outcomes.
- **Reviewer Comments:**
  - Accuracy: `___________________________`
  - Required Edits: `___________________________`

---

## Scenario 5: Free Legal Aid (NALSA)

- **Sources:** `data/laws/nalsa_free_legal_aid.txt`
- **Statutes & Authorities Cited:**
  - **Legal Services Authorities Act, 1987** (NALSA, SLSA, DLSA, Lok Adalat)
  - **Eligibility Cited:** Women, children, SC/ST members, industrial workers, victims of trafficking/forced labour, persons with disabilities, persons in custody, disaster/violence victims, and individuals below state income limits (typically Rs. 1 lakh to Rs. 5 lakh; Rs. 5 lakh for Supreme Court).
  - **Services Cited:** Free lawyer, court/process/witness fees, drafting applications/appeals, certified copies, mediation & Lok Adalat.
  - **Helpline / Portal:** `15100`, `nalsa.gov.in`.
- **Reviewer Questions / Check:**
  - Confirm eligibility categories and state income limit range description.
- **Reviewer Comments:**
  - Accuracy: `___________________________`
  - Required Edits: `___________________________`

---

## Flagged Legal Strings (`docs/translation-review.csv`)

The following keys in `docs/translation-review.csv` are tagged `"legal wording, needs human review"` and remain in `draft` status across all 5 languages (`en`, `hi`, `mr`, `ta`, `bn`):

- `topics.consumer`, `topics.labour`, `topics.women_family`, `topics.police_fir`, `topics.property`, `topics.records`, `topics.general`
- `topicChips.consumer[0..3]` (defective product, refused refund, online order never arrived, warranty claim rejected)
- `topicChips.labour[0..3]` (unpaid salary, fired without notice/final pay, PF/gratuity blocked, unsafe workplace/unpaid overtime)
- `topicChips.women_family[0..3]` (domestic violence help, maintenance/alimony, workplace harassment, property rights of daughters and wives)
- `topicChips.police_fir[0..3]` (police refused FIR, Zero FIR, arrest rights, bail process)
- `topicChips.property[0..3]` (landlord deposit/eviction, property mutation/registry, boundary/encroachment dispute, ancestral property share)

**Reviewer Comments on Translations:** `___________________________`

---

## Emergency & Self-Harm Safety Triggers (`src/lib/safety.ts`)

KYR runs a deterministic multilingual safety detector (`hasEmergencySignal` and `hasSelfHarmSignal`) before and during chat handling. When triggered, KYR displays an immediate emergency banner (`112`, `181`, `1098`, `15100`) and instructs the AI to prioritize immediate safety.

### Normalization Rules
- Lowercases text, NFKC normalizes, strips zero-width characters, collapses whitespace, and normalizes punctuation.
- Avoids bare keyword false positives (e.g., `"kill"` alone in `"kill time"`, `"dead"` in `"dead battery"`, `"beat"` in `"beat traffic"`, `"hit"` in `"hit the road"`).

### Trigger Categories
1. **English Immediate Danger (`ENGLISH_DANGER_PATTERNS`)**:
   - Direct crisis phrases (`in immediate danger`, `call police now`, `bleeding heavily`, `someone broke in`, `locked me in`, `won't let me leave`, `right now`)
   - Person-context violence verbs (`beat|beating|hitting|choking|strangling|stabbing|attacking|threatening|hurting|assaulting` + person object like `me|us|my wife|my husband|my child|mother|father|sister|brother|someone|neighbor`)
   - Weapons/threats (`threatened me with a knife/gun/weapon/acid`, `going to kill me/us/my ...`, `trying to kill me`, `wants to kill me`, `hit me`, `slapped me`, `pushed me down`)
   - Active self-harm phrases also trigger `hasEmergencySignal` (`want to die`, `going to kill myself`, `end my life`, `suicide`).
2. **Self-Harm Support (`SELF_HARM_PATTERNS`)**:
   - Triggers both the emergency banner and a gentle support line (`chat.selfHarmSupport` with Tele-MANAS `14416` / `1800-891-4416` and `112`).
   - Covers English, Hindi (`आत्महत्या`, `खुदकुशी`, `मरना चाहता/चाहती`, `जान देना`), Marathi (`आत्महत्या`, `जगायचे नाही`, `जीव द्यावा`), Tamil (`தற்கொலை`, `சாகணும்`, `உயிரை விட`), Bengali (`আত্মহত্যা`, `মরতে চাই`, `নিজেকে শেষ`), and Latin transliterations (`khudkushi`, `aatmahatya`, `marna chahta`, `maraycha aahe`, `saaganum`, `morte chai`).
3. **Hindi, Marathi, Tamil, Bengali Danger Patterns & Transliterations**:
   - Covers physical assault (`मार रहा है`, `मारपीट`, `गला दबा`, `चाकू से`, `mar raha hai`, `gala daba`, `maar rahe`, `मारायला`, `जीव मारण्याची धमकी`, `அடிக்கிறான்`, `கத்தியால்`, `கொலை மிரட்டல்`, `মারধর`, `ছুরি`, `মেরে ফেলবে`, `বাঁচাও`, `बचाओ`, `कापा`, `காப்பாத்துங்க`).

**Safety Reviewer Comments:** `___________________________`
