export const CYBER_FACTS_LAST_VERIFIED = "2026-12-12";

export interface VerifiedFact<T> {
  value: T;
  sourceUrl: string;
  lastVerified: string;
  verified: boolean;
}

export const CYBER_FACTS = {
  helpline1930: {
    value: "1930",
    sourceUrl: "https://cybercrime.gov.in",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  portalUrl: {
    value: "https://cybercrime.gov.in",
    sourceUrl: "https://cybercrime.gov.in",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  emergency112: {
    value: "112",
    sourceUrl: "https://www.india.gov.in/spotlight/112-india",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  childline1098: {
    value: "1098",
    sourceUrl: "https://www.childlineindia.org",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  nalsa15100: {
    value: "15100",
    sourceUrl: "https://nalsa.gov.in",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  rbiCircularRef: {
    value: "RBI/2017-18/15 (DBR.No.Leg.BC.78/09.07.005/2017-18, July 6, 2017)",
    sourceUrl: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<string>,

  rbiZeroLiabilityWorkingDays: {
    value: 3,
    sourceUrl: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<number>,

  rbiLimitedLiabilityMaxWorkingDays: {
    value: 7,
    sourceUrl: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<number>,

  rbiShadowReversalWorkingDays: {
    value: 10,
    sourceUrl: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: true,
  } satisfies VerifiedFact<number>,

  portalFormStepsUnverified: {
    value: "Verify the exact menu labels and sub-category names on cybercrime.gov.in when filing.",
    sourceUrl: "https://cybercrime.gov.in",
    lastVerified: CYBER_FACTS_LAST_VERIFIED,
    verified: false,
  } satisfies VerifiedFact<string>,
} as const;

// Fix shadow reversal URL to official RBI circular URL
export const RBI_CIRCULAR_URL =
  "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040";
