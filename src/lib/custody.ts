/**
 * "The police have taken someone in my family": detection and the guided
 * conversation for it. The facts come from data/laws/arrest_custody_rights.txt
 * (checked against the BNSS and Constitution texts); this file only decides
 * when that guide applies and how the assistant should walk the family
 * through it by voice.
 */

const CUSTODY_PATTERNS: RegExp[] = [
  // English
  /\b(arrest(ed)?|custody|detained|detention|lock-?up|remand|habeas corpus)\b/i,
  /\bpolice\b.{0,40}\b(took|taken|picked( him| her| them)? up|caught|holding|detain|won'?t (tell|let))\b/i,
  /\b(took|taken|picked up)\b.{0,30}\bpolice\b/i,
  // Hindi
  /गिरफ्ता?र|गिरफ़्तार|हिरासत|पुलिस.{0,20}(ले गई|ले गए|ले गयी|उठा ले|पकड़ ले|पकड़ लिया)|हवालात/,
  // Marathi
  /अटक|ताब्यात|पोलिसांनी.{0,20}(नेले|पकडले|उचलले)/,
  // Tamil
  /கைது|காவலில்|போலீஸ்.{0,25}(அழைத்து|பிடித்து|கொண்டு)/,
  // Bengali
  /গ্রেফতার|গ্রেপ্তার|হেফাজত|পুলিশ.{0,20}(নিয়ে গেছে|ধরে নিয়ে|তুলে নিয়ে)/,
];

/** Whether a message is about someone being arrested or held by the police. */
export function hasCustodySignal(text: string): boolean {
  const t = (text || "").normalize("NFC");
  return CUSTODY_PATTERNS.some((re) => re.test(t));
}

/**
 * Added to the system prompt for custody conversations. Keeps each spoken
 * reply short and moves the family one step at a time.
 */
export const CUSTODY_GUIDE = `CUSTODY GUIDE - the user says the police have taken someone (often a parent asking about a son or husband). They may be frightened and may not read. Speak calmly and simply, one step per reply:
1. First reply: one sentence of reassurance; then the 3 most important rights in plain words: the police must tell the family where he is held (BNSS 48); he must be produced before a Magistrate within 24 hours (Constitution Article 22); he gets a free lawyer: call 15100. Then ask ONE question: do they know the police station, or the FIR number?
2. If they give an FIR number and station, or a CNR: look it up (they are family, so that is consent) and say the offence, the court and the next date. If the offence is bailable, say he has a right to bail.
3. If they do not know where he is: tell them to ask the district police control room or the station's designated officer, who must keep the list of arrested people (BNSS 37), and offer the short script of what to say at the station.
4. If more than 24 hours have passed with no information, or he may be hurt: tell them a free legal aid lawyer (15100 or the District Legal Services Authority at the district court) can file habeas corpus in the High Court, and to ask for a medical examination (BNSS 53).
Script for the station, if asked: "My [son/husband], [name], was taken by the police on [date]. The law says you must tell the family where he is held and why. Please tell me the FIR number, the offence, and which court he goes to. I want a copy of the memo of arrest."
Never promise an outcome. Never tell them to pay anyone. Use only the facts in the LOCAL LAW SUMMARIES or tool results.`;
