/**
 * Non-person entries frequently found in auto-parsed eCourtsIndia advocate lists.
 * Kept in a dedicated config file so filtering rules can be maintained centrally.
 */
export const NON_PERSON_EXACT_LABELS = [
  "advocate",
  "adv",
  "counsel",
  "lawyer",
  "r1",
  "r2",
  "r3",
  "p1",
  "p2",
  "na",
  "nil",
  "none",
] as const;

export const NON_PERSON_PHRASE_PATTERNS: readonly RegExp[] = [
  /\bpublic\s+prosecutor\b/i,
  /\badditional\s+public\s+prosecutor\b/i,
  /\bspecial\s+public\s+prosecutor\b/i,
  /\bgovernment\s+pleader\b/i,
  /\bstanding\s+counsel\s+for\b/i,
  /\bjudge\b/i,
  /\bmagistrate\b/i,
  /\bcourt\b/i,
  /\btribunal\b/i,
  /\bcommission\b/i,
  /\bbench\b/i,
  /\bregistrar\b/i,
  /\bhon'?ble\b/i,
  /\b(?:r1|r2)\b/i,
];
