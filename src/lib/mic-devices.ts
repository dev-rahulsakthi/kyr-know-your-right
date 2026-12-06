import { VAD_VOLUME_THRESHOLD } from "./audio-recorder";

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
  isDefault: boolean;
}

const BLUETOOTH_KEYWORDS = ["bluetooth", "hands-free", "airpods", "buds"];

/**
 * Returns true if the microphone label indicates a Bluetooth/headset profile.
 */
export function isBluetoothDeviceLabel(label: string): boolean {
  const lower = label.toLowerCase();
  return BLUETOOTH_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Computes an adaptive speech threshold from the measured 500ms noise floor,
 * capped by maxThreshold (VAD_VOLUME_THRESHOLD).
 */
export function computeAdaptiveThreshold(
  noiseFloor: number,
  maxThreshold: number = VAD_VOLUME_THRESHOLD
): number {
  const safeFloor = Number.isFinite(noiseFloor) && noiseFloor > 0 ? noiseFloor : 0;
  return Math.min(maxThreshold, Math.max(safeFloor * 3, 0.008));
}

/**
 * Normalizes enumerated audioinput devices, marking the system default.
 */
export function normalizeAudioInputDevices(
  rawDevices: Array<{ deviceId: string; kind: string; label?: string }>
): AudioInputDeviceInfo[] {
  const inputs = rawDevices.filter((d) => d.kind === "audioinput");
  const hasExplicitDefault = inputs.some((d) => d.deviceId === "default");

  return inputs.map((d, index) => {
    const isDefault = hasExplicitDefault ? d.deviceId === "default" : index === 0;
    const rawLabel = (d.label || "").trim();
    const fallbackLabel = isDefault
      ? "Default microphone"
      : `Microphone ${index + 1}`;
    return {
      deviceId: d.deviceId,
      label: rawLabel || fallbackLabel,
      isDefault,
    };
  });
}

/**
 * Enumerates browser audioinput devices via navigator.mediaDevices.enumerateDevices().
 */
export async function listAudioInputDevices(): Promise<AudioInputDeviceInfo[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    return [];
  }
  const raw = await navigator.mediaDevices.enumerateDevices();
  return normalizeAudioInputDevices(raw);
}

/**
 * Resolves the active device selection after enumeration or devicechange,
 * falling back to the default device if the previously selected device disappeared.
 */
export function resolveSelectedDevice(
  devices: AudioInputDeviceInfo[],
  currentDeviceId: string | null
): {
  selectedId: string | null;
  fellBack: boolean;
  selectedDevice: AudioInputDeviceInfo | null;
  defaultDevice: AudioInputDeviceInfo | null;
} {
  const defaultDevice =
    devices.find((d) => d.isDefault) ?? devices[0] ?? null;

  if (!currentDeviceId) {
    return {
      selectedId: defaultDevice?.deviceId ?? null,
      fellBack: false,
      selectedDevice: defaultDevice,
      defaultDevice,
    };
  }

  const match = devices.find((d) => d.deviceId === currentDeviceId);
  if (match) {
    return {
      selectedId: match.deviceId,
      fellBack: false,
      selectedDevice: match,
      defaultDevice,
    };
  }

  return {
    selectedId: defaultDevice?.deviceId ?? null,
    fellBack: true,
    selectedDevice: defaultDevice,
    defaultDevice,
  };
}
