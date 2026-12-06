export const HELPLINES_LAST_VERIFIED = "2026-12-06";

export interface HelplineEntry {
  id: "nalsa" | "emergency" | "women" | "child" | "cyber" | "consumer";
  number: string;
  labelKey: string;
  whenToCallKey: string;
  emergencyPriority?: boolean;
}

export const VERIFIED_HELPLINES: readonly HelplineEntry[] = [
  {
    id: "nalsa",
    number: "15100",
    labelKey: "help.nalsaName",
    whenToCallKey: "help.whenNalsa",
    emergencyPriority: true,
  },
  {
    id: "emergency",
    number: "112",
    labelKey: "help.emergencyName",
    whenToCallKey: "help.whenEmergency",
    emergencyPriority: true,
  },
  {
    id: "women",
    number: "181",
    labelKey: "help.womenName",
    whenToCallKey: "help.whenWomen",
    emergencyPriority: true,
  },
  {
    id: "child",
    number: "1098",
    labelKey: "help.childName",
    whenToCallKey: "help.whenChild",
    emergencyPriority: true,
  },
  {
    id: "cyber",
    number: "1930",
    labelKey: "help.cyberName",
    whenToCallKey: "help.whenCyber",
  },
  {
    id: "consumer",
    number: "1915",
    labelKey: "help.consumerName",
    whenToCallKey: "help.whenConsumer",
  },
] as const;

export const EMERGENCY_HELPLINES: readonly HelplineEntry[] =
  VERIFIED_HELPLINES.filter((h) => h.emergencyPriority);
