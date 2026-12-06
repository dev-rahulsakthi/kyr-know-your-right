import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  DEFAULT_SETTINGS,
  clampSpeechRate,
  loadSettingsFromStorage,
  saveSettingsToStorage,
  validateSettings,
} from "../src/lib/settings";
import {
  EMERGENCY_HELPLINES,
  HELPLINES_LAST_VERIFIED,
  VERIFIED_HELPLINES,
} from "../src/lib/helplines";
import {
  buildGoogleCalendarUrl,
  buildHearingIcs,
  buildOutlookCalendarUrl,
  escapeIcsText,
  isAppleTouchDevice,
  pickCalendarAction,
  foldIcsLine,
  isFutureHearingDate,
  parseHearingDateIso,
} from "../src/lib/ics";
import { getStageChecklist, getTopicChecklist } from "../src/lib/checklists";
import { CATALOGS, translate } from "../src/lib/i18n/index";
import { LanguageCode, TopicId } from "../src/lib/types";

test("speech-rate setting: default is 1.0, persists, and clamps to [0.5, 2.0]", () => {
  assert.equal(DEFAULT_SETTINGS.speechRate, 1.0);
  assert.equal(clampSpeechRate(0.1), 0.5);
  assert.equal(clampSpeechRate(5.0), 2.0);
  assert.equal(clampSpeechRate(Number.NaN), 1.0);
  assert.equal(clampSpeechRate("fast"), 1.0);
  assert.equal(clampSpeechRate(0.85), 0.85);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  saveSettingsToStorage({ ...DEFAULT_SETTINGS, speechRate: 1.2 }, mockStorage);
  assert.equal(loadSettingsFromStorage(mockStorage).speechRate, 1.2);
  assert.equal(validateSettings({ speechRate: 99 }).speechRate, 2.0);
  assert.equal(validateSettings({ speechRate: 0.01 }).speechRate, 0.5);
});

test("helplines single source powers HelpPanel and emergency banner in all 5 languages", () => {
  assert.ok(VERIFIED_HELPLINES.length >= 5);
  assert.ok(EMERGENCY_HELPLINES.length >= 3);
  assert.ok(HELPLINES_LAST_VERIFIED.length >= 8);

  const helpPanelSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/HelpPanel.tsx"),
    "utf8"
  );
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/page.tsx"),
    "utf8"
  );
  assert.match(helpPanelSrc, /VERIFIED_HELPLINES/);
  assert.match(helpPanelSrc, /HELPLINES_LAST_VERIFIED/);
  assert.match(helpPanelSrc, /href=\{`tel:\$\{item\.number\}`\}/);
  assert.match(pageSrc, /EMERGENCY_HELPLINES/);

  const langs: LanguageCode[] = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"];
  for (const lang of langs) {
    for (const h of VERIFIED_HELPLINES) {
      assert.ok(translate(lang, h.labelKey).length > 0);
      assert.ok(translate(lang, h.whenToCallKey).length > 0);
    }
    assert.ok(translate(lang, "help.callBtn").length > 0);
    assert.ok(translate(lang, "help.lastVerified", { date: HELPLINES_LAST_VERIFIED }).length > 0);
  }
});

test("ics builder: 12+ cases covering RFC 5545 CRLF, folding, escaping, UID, VALARM, and privacy", () => {
  // 1. Basic valid future date
  const ics = buildHearingIcs(
    {
      courtName: "District Court, Pune",
      hearingDate: "2027-05-15",
      stage: "Appearance",
    },
    new Date("2026-12-06T10:00:00Z")
  );
  assert.ok(ics);
  // 2. CRLF line endings
  assert.ok(ics.includes("\r\n"));
  assert.ok(!/[^\r]\n/.test(ics));
  // 3. All-day DTSTART/DTEND
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270515\r\n"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20270516\r\n"));
  // 4. DTSTAMP present
  assert.ok(ics.includes("DTSTAMP:20261206T100000Z\r\n"));
  // 5. 1-day-before VALARM
  assert.ok(ics.includes("BEGIN:VALARM\r\n"));
  assert.ok(ics.includes("TRIGGER:-P1D\r\n"));
  // 6. Stable UID without CNR or party name
  const uidLine = ics.split("\r\n").find((l) => l.startsWith("UID:"));
  assert.ok(uidLine && uidLine.startsWith("UID:kyr-hearing-2027-05-15-"));
  // 7. Escapes commas, semicolons, newlines
  assert.equal(escapeIcsText("A, B; C\nD"), "A\\, B\\; C\\nD");
  // 8. Line folding at <= 75 octets
  const longLine = "DESCRIPTION:" + "A".repeat(180);
  const folded = foldIcsLine(longLine);
  for (const part of folded.split("\r\n")) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 75);
  }
  // 9. Optional cnrLast4 included only when provided
  const withLast4 = buildHearingIcs({
    courtName: "City Civil Court",
    hearingDate: "2027-06-01",
    stage: "Evidence",
    cnrLast4: "9876",
  });
  assert.ok(withLast4 && withLast4.includes("(...9876)"));
  // 10. Never includes full CNR or party name
  assert.ok(!withLast4?.includes("MHPU010012342026"));
  // 11. Unparseable or empty dates return null
  assert.equal(parseHearingDateIso(""), null);
  assert.equal(parseHearingDateIso("Not scheduled"), null);
  assert.equal(buildHearingIcs({ courtName: "X", hearingDate: "bad", stage: "Y" }), null);
  // 12. Past vs future date detection
  assert.equal(isFutureHearingDate("2020-01-01", new Date("2026-12-06T00:00:00Z")), false);
  assert.equal(isFutureHearingDate("2027-01-10", new Date("2026-12-06T00:00:00Z")), true);
  // 13. AddHearingToCalendarButton hides when date is missing/past
  const btnSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/AddHearingToCalendarButton.tsx"),
    "utf8"
  );
  assert.match(btnSrc, /if \(isDisposed \|\| !isFutureHearingDate\(hearingDate\)\) \{\s*return null;/);
});

test("checklists: complete across all stages and topics in all 5 languages without CNR/names", () => {
  const langs: LanguageCode[] = ["en-IN", "hi-IN", "mr-IN", "ta-IN", "bn-IN"];
  const stages = ["Appearance", "Evidence", "Arguments", "Unknown Stage"];
  const topics: TopicId[] = [
    "consumer",
    "labour",
    "women_family",
    "police_fir",
    "property",
    "records",
    "general",
  ];

  for (const lang of langs) {
    for (const s of stages) {
      const c = getStageChecklist(s, lang);
      assert.ok(c.title.length > 0);
      assert.ok(c.items.length >= 5 && c.items.length <= 8);
      assert.ok(c.footer.includes("15100"));
    }
    for (const topic of topics) {
      const c = getTopicChecklist(topic, lang);
      assert.ok(c.title.length > 0);
      assert.ok(c.items.length >= 5 && c.items.length <= 8);
      assert.ok(c.footer.includes("15100"));
    }
    assert.ok(CATALOGS[lang].checklist.printNote.length > 0);
  }

  const printBtnSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/PrintableChecklistButton.tsx"),
    "utf8"
  );
  assert.equal(/petitioner|respondent|cnr/i.test(printBtnSrc), false);
});

test("cost:estimate script exits with code 2 when prices are null and prints missing field names", () => {
  const res = spawnSync(
    process.execPath,
    [path.join(process.cwd(), "scripts/cost-estimate.mjs")],
    { encoding: "utf8" }
  );
  assert.equal(res.status, 2);
  assert.match(res.stderr, /sarvamSttPerMinute/);
  assert.match(res.stderr, /aiInputPer1MTokens\.groq/);
  assert.match(res.stderr, /ecourtsCaseDetailPerCall/);
  assert.equal(res.stdout.trim(), "");
});

test("calendar action picker and Google/Outlook URL builders handle iOS, iPadOS, Android, and desktop", () => {
  assert.equal(
    isAppleTouchDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15"
    ),
    true
  );
  assert.equal(
    pickCalendarAction({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      platform: "iPhone",
      maxTouchPoints: 5,
    }),
    "ios-share"
  );
  // iPadOS desktop mode reports Macintosh / MacIntel with maxTouchPoints > 1
  assert.equal(
    pickCalendarAction({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
      platform: "MacIntel",
      maxTouchPoints: 5,
    }),
    "ios-share"
  );
  // Android Chrome -> google-web
  assert.equal(
    pickCalendarAction({
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile",
      platform: "Linux armv8l",
      maxTouchPoints: 5,
    }),
    "google-web"
  );
  // Windows Chrome -> google-web
  assert.equal(
    pickCalendarAction({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0",
      platform: "Win32",
      maxTouchPoints: 0,
    }),
    "google-web"
  );

  const gUrl = buildGoogleCalendarUrl({
    courtName: "District Court, Pune",
    hearingDate: "2027-06-15",
    stage: "Evidence",
    cnrLast4: "2026",
  });
  assert.ok(gUrl);
  assert.ok(gUrl.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE"));
  assert.match(gUrl, /dates=20270615%2F20270616/);
  assert.match(gUrl, /2026/);
  assert.doesNotMatch(gUrl, /TEST01/);

  const oUrl = buildOutlookCalendarUrl({
    courtName: "District Court, Pune",
    hearingDate: "2027-06-15",
    stage: "Evidence",
  });
  assert.ok(oUrl);
  assert.ok(oUrl.startsWith("https://outlook.live.com/calendar/0/deeplink/compose?"));
  assert.match(oUrl, /startdt=2027-06-15/);
  assert.match(oUrl, /enddt=2027-06-16/);
  assert.match(oUrl, /allday=true/);
});
