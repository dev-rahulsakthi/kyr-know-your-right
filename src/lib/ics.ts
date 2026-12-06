export interface HearingIcsInput {
  courtName: string;
  hearingDate: string;
  stage: string;
  cnrLast4?: string;
  title?: string;
  description?: string;
}

/**
 * Parses a hearing date string into YYYY-MM-DD, or null if unparseable.
 */
export function parseHearingDateIso(raw: string): string | null {
  const s = (raw || "").trim();
  if (!s) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    if (isValidCalendarDate(Number(y), Number(m), Number(d))) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  const dmyMatch = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    if (isValidCalendarDate(Number(y), Number(m), Number(d))) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getUTCFullYear();
    const m = String(parsed.getUTCMonth() + 1).padStart(2, "0");
    const d = String(parsed.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return null;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns true if the hearing date parses to today or a future date (UTC day).
 */
export function isFutureHearingDate(
  raw: string,
  now: Date = new Date()
): boolean {
  const iso = parseHearingDateIso(raw);
  if (!iso) return false;
  const todayIso = now.toISOString().slice(0, 10);
  return iso >= todayIso;
}

/**
 * Escapes RFC 5545 text characters: backslash, semicolon, comma, newline.
 */
export function escapeIcsText(text: string): string {
  return (text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Folds an RFC 5545 content line at 75 UTF-8 octets using CRLF + single space.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = " " + ch;
      currentBytes = 1 + chBytes;
      limit = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join("\r\n");
}

function addOneDayIso(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

function stableShortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function formatDtstampUtc(now: Date): string {
  return (
    now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"
  );
}

/**
 * Builds an RFC 5545 all-day calendar event (.ics) for a court hearing.
 * Never includes party names or full CNRs.
 */
function formatCalendarFields(input: HearingIcsInput): {
  isoDate: string;
  nextIsoDate: string;
  safeCourt: string;
  summary: string;
  description: string;
} | null {
  const isoDate = parseHearingDateIso(input.hearingDate);
  if (!isoDate) return null;

  const nextIsoDate = addOneDayIso(isoDate);
  const safeCourt = (input.courtName || "").trim();
  const safeStage = (input.stage || "").trim();
  const safeTitleBase = (input.title || "Court hearing").trim();
  const safeLast4 =
    input.cnrLast4 && /^[A-Z0-9]{4}$/i.test(input.cnrLast4.trim())
      ? input.cnrLast4.trim().toUpperCase()
      : "";

  const summary = safeLast4
    ? `${safeTitleBase} (...${safeLast4})`
    : safeTitleBase;

  const description =
    input.description?.trim() ||
    `${safeStage ? `Stage: ${safeStage}. ` : ""}Verify on ecourts.gov.in. Information only, not legal advice.`;

  return { isoDate, nextIsoDate, safeCourt, summary, description };
}

export function buildGoogleCalendarUrl(input: HearingIcsInput): string | null {
  const fields = formatCalendarFields(input);
  if (!fields) return null;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: fields.summary,
    dates: `${fields.isoDate.replace(/-/g, "")}/${fields.nextIsoDate.replace(/-/g, "")}`,
    details: fields.description,
    location: fields.safeCourt,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildOutlookCalendarUrl(input: HearingIcsInput): string | null {
  const fields = formatCalendarFields(input);
  if (!fields) return null;
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: fields.summary,
    startdt: fields.isoDate,
    enddt: fields.nextIsoDate,
    body: fields.description,
    location: fields.safeCourt,
    allday: "true",
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export function buildHearingIcs(
  input: HearingIcsInput,
  now: Date = new Date()
): string | null {
  const fields = formatCalendarFields(input);
  if (!fields) return null;

  const { isoDate, nextIsoDate, safeCourt, summary, description } = fields;
  const dtStart = isoDate.replace(/-/g, "");
  const dtEnd = nextIsoDate.replace(/-/g, "");
  const dtStamp = formatDtstampUtc(now);
  const safeStage = (input.stage || "").trim();

  const uidHash = stableShortHash(`${isoDate}|${safeCourt}|${safeStage}`);
  const uid = `kyr-hearing-${isoDate}-${uidHash}@knowyourright.local`;

  const rawLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//KYR Know Your Right//Hearing Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    ...(safeCourt ? [`LOCATION:${escapeIcsText(safeCourt)}`] : []),
    `DESCRIPTION:${escapeIcsText(description)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(summary)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return rawLines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export type CalendarActionKind = "ios-share" | "google-web" | "ics-download";

export function isAppleTouchDevice(
  userAgent: string,
  platform = "",
  maxTouchPoints = 0
): boolean {
  if (/iPad|iPhone|iPod/i.test(userAgent || "")) {
    return true;
  }
  const isMacReporting =
    platform === "MacIntel" || /Macintosh/i.test(userAgent || "");
  return isMacReporting && maxTouchPoints > 1;
}

export function pickCalendarAction(opts: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}): CalendarActionKind {
  if (
    isAppleTouchDevice(
      opts.userAgent,
      opts.platform ?? "",
      opts.maxTouchPoints ?? 0
    )
  ) {
    return "ios-share";
  }
  return "google-web";
}
