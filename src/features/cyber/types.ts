import type { LanguageCode } from "@/lib/types";

export const FRAUD_TYPES = [
  "upi_payment_fraud",
  "fake_bank_or_kyc_call",
  "phishing_link_or_sms",
  "otp_fraud",
  "investment_or_trading_scam",
  "crypto_scam",
  "job_or_task_scam",
  "loan_app_harassment",
  "sextortion_or_blackmail",
  "social_media_impersonation_or_hacked_account",
  "online_shopping_or_refund_fraud",
  "courier_or_digital_arrest_scam",
  "card_fraud",
  "sim_swap",
  "remote_access_app_fraud",
  "romance_or_matrimonial_scam",
  "lottery_or_prize_scam",
  "utility_bill_scam",
  "qr_code_scam",
  "fake_customer_care",
  "other",
] as const;

export type FraudType = (typeof FRAUD_TYPES)[number];

export type TransactionMode =
  | "upi"
  | "imps"
  | "neft"
  | "rtgs"
  | "card"
  | "netbanking"
  | "wallet"
  | "cash"
  | "other";

export interface CyberTransaction {
  amountInr: number | null;
  dateTime: string;
  mode: TransactionMode;
  utr: string;
  fromBankOrApp: string;
  fromAccountLast4: string;
  toAccountOrUpiId: string;
  toBank: string;
  needsCheck?: boolean;
}

export interface SuspectDetails {
  phones: string[];
  upiIds: string[];
  bankAccounts: string[];
  websites: string[];
  emails: string[];
  socialProfiles: string[];
  appNames: string[];
  names: string[];
}

export interface ReportedStatus {
  called1930: boolean;
  complaintAckNo: string;
  bankInformed: boolean;
  policeInformed: boolean;
}

export type UrgencyLevel = "call_now" | "report_soon" | "info";

export type MissingFieldKey =
  | "incidentDate"
  | "amount"
  | "utr"
  | "fromBankOrApp"
  | "suspectContact"
  | "narrativeShort";

export interface CyberCaseDraft {
  fraudType: FraudType;
  otherDescription: string;
  incidentDate: string;
  incidentTime?: string;
  discoveredDate: string;
  moneyLost: boolean;
  totalAmountInr: number | null;
  transactions: CyberTransaction[];
  suspect: SuspectDetails;
  narrative: string;
  languageCode: LanguageCode;
  reportedStatus: ReportedStatus;
  evidenceDone: string[];
  missingFields: MissingFieldKey[];
  urgency: UrgencyLevel;
  summaryLocal: string;
}

export type CyberStepIndex = 0 | 1 | 2 | 3 | 4;

export type FilingChannel = "helpline" | "portal" | "bank" | "police";

export interface TrackerEntry {
  id: string;
  channel: FilingChannel;
  reference: string;
  filedOn: string;
  note: string;
}

export interface SavedCyberTracker {
  version: 1;
  savedAt: string;
  expiresAt: string;
  tracker: TrackerEntry[];
}

export interface CyberPartner {
  id: string;
  name: string;
  kind: "bank" | "ngo" | "police";
  letterAddressLines: string[];
}
