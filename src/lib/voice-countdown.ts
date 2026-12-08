export const RECORDING_COUNTDOWN_START_SEC = 20;
export const RECORDING_MAX_SECONDS = 29;

export interface CountdownState {
  showCountdown: boolean;
  secondsLeft: number;
  progressPct: number;
  announceTenSecondsLeft: boolean;
}

export function getCountdownState(
  secondsElapsed: number,
  isRecording: boolean,
  maxSeconds = RECORDING_MAX_SECONDS
): CountdownState {
  if (maxSeconds <= 0) {
    return {
      showCountdown: false,
      secondsLeft: 0,
      progressPct: 100,
      announceTenSecondsLeft: false,
    };
  }
  if (!isRecording || secondsElapsed < RECORDING_COUNTDOWN_START_SEC) {
    return {
      showCountdown: false,
      secondsLeft: Math.max(0, 30 - secondsElapsed),
      progressPct: 100,
      announceTenSecondsLeft: false,
    };
  }
  const secondsLeft = Math.max(0, 30 - secondsElapsed);
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / 10) * 100));
  return {
    showCountdown: true,
    secondsLeft,
    progressPct,
    announceTenSecondsLeft: secondsElapsed === RECORDING_COUNTDOWN_START_SEC,
  };
}

export type WakeEngineStatus = "picovoice" | "browser" | "unavailable";

export function getWakeEngineLabelKey(status: WakeEngineStatus): string {
  switch (status) {
    case "picovoice":
      return "settings.enginePicovoice";
    case "browser":
      return "settings.engineBrowser";
    default:
      return "settings.engineUnavailable";
  }
}
