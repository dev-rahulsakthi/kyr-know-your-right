/**
 * Automatic microphone selection: prefers connected wired, USB, or Bluetooth headsets
 * over built-in/webcam microphones, excluding virtual/loopback devices.
 */

export interface RawAudioDeviceLike {
  deviceId: string;
  kind?: string;
  label?: string;
  groupId?: string;
}

export interface ScoredMicrophoneCandidate {
  deviceId: string;
  label: string;
  groupId: string;
  score: number;
  isSystemDefault: boolean;
  excluded: boolean;
}

const EXCLUDED_KEYWORDS = ["stereo mix", "virtual", "loopback", "monitor"];
const PREFERRED_KEYWORDS = [
  "headset",
  "headphone",
  "earphone",
  "earbud",
  "buds",
  "airpods",
  "hands-free",
  "bluetooth",
  "usb",
  "wired",
];
const PENALIZED_KEYWORDS = [
  "built-in",
  "internal",
  "microphone array",
  "realtek",
  "webcam",
  "camera",
];

/**
 * Scores a single physical microphone label.
 * Returns { score, excluded }.
 */
export function scoreMicrophoneLabel(label: string): {
  score: number;
  excluded: boolean;
} {
  const lower = (label || "").toLowerCase();
  if (EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw))) {
    return { score: -Infinity, excluded: true };
  }

  let score = 0;
  if (PREFERRED_KEYWORDS.some((kw) => lower.includes(kw))) {
    score += 10;
  }
  if (PENALIZED_KEYWORDS.some((kw) => lower.includes(kw))) {
    score -= 5;
  }
  return { score, excluded: false };
}

function stripWindowsRolePrefix(label: string): string {
  return label.replace(/^(?:default|communications)\s*-\s*/i, "").trim();
}

export function isHeadsetOrHeadphoneLabel(label: string): boolean {
  const lower = (label || "").toLowerCase();
  return PREFERRED_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Computes scored physical microphone candidates from enumerateDevices() output,
 * using the "default" virtual entry's groupId to identify the system default physical device.
 * Hides "default" / "communications" virtual entries and duplicate friendly names.
 */
export function getScoredMicrophoneCandidates(
  devices: RawAudioDeviceLike[],
  defaultDevice?: RawAudioDeviceLike | null
): ScoredMicrophoneCandidate[] {
  const audioInputs = devices.filter(
    (d) => !d.kind || d.kind === "audioinput"
  );
  const virtualDefault =
    defaultDevice ?? audioInputs.find((d) => d.deviceId === "default") ?? null;
  const defaultGroupId = virtualDefault?.groupId || "";

  const physical = audioInputs.filter(
    (d) => d.deviceId !== "default" && d.deviceId !== "communications"
  );

  const seen = new Set<string>();
  const out: ScoredMicrophoneCandidate[] = [];

  for (let idx = 0; idx < physical.length; idx++) {
    const d = physical[idx];
    const rawLabel = (d.label || "").trim();
    const friendlyLabel = stripWindowsRolePrefix(rawLabel) || `Microphone ${idx + 1}`;
    const groupId = d.groupId || "";
    const dedupKey = `${friendlyLabel.toLowerCase()}||${groupId}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const { score, excluded } = scoreMicrophoneLabel(friendlyLabel);
    const isSystemDefault = Boolean(
      defaultGroupId && groupId && groupId === defaultGroupId
    );
    out.push({
      deviceId: d.deviceId,
      label: friendlyLabel,
      groupId,
      score,
      isSystemDefault,
      excluded,
    });
  }

  return out;
}

/**
 * Picks the best microphone deviceId from enumerated audioinput devices.
 * Returns null when no preferred headset/external mic matches so the system default is used.
 */
export function pickBestMicrophone(
  devices: RawAudioDeviceLike[],
  defaultDevice?: RawAudioDeviceLike | null
): string | null {
  const candidates = getScoredMicrophoneCandidates(devices, defaultDevice).filter(
    (c) => !c.excluded
  );
  if (candidates.length === 0) {
    return null;
  }

  let best: ScoredMicrophoneCandidate | null = null;
  let bestIndex = -1;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.score <= 0) continue;

    if (!best) {
      best = c;
      bestIndex = i;
      continue;
    }

    if (c.score > best.score) {
      best = c;
      bestIndex = i;
    } else if (c.score === best.score) {
      // Tie-breaker 1: prefer system default physical device
      if (c.isSystemDefault && !best.isSystemDefault) {
        best = c;
        bestIndex = i;
      } else if (c.isSystemDefault === best.isSystemDefault && i > bestIndex) {
        // Tie-breaker 2: prefer the most recently connected device (later in list)
        best = c;
        bestIndex = i;
      }
    }
  }

  return best ? best.deviceId : null;
}
