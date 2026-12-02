// What a client does, as opposed to which licence it holds. Some sector rules bind only clients that do something
// (digital lending, issuing credit cards) and only the processing activities that do it (library v1.4.0 onwards).
export interface BusinessActivity { code: string; label: string; fromScoping: boolean }

export const BUSINESS_ACTIVITIES: BusinessActivity[] = [
  { code: "digital_lending", label: "Digital lending", fromScoping: true },
  { code: "microfinance", label: "Microfinance loans", fromScoping: true },
  { code: "credit_cards", label: "Issuing credit cards", fromScoping: true },
  { code: "payment_apps", label: "Mobile payment or banking apps", fromScoping: true },
  { code: "aa_participant", label: "Sharing or receiving data through account aggregators", fromScoping: true },
  // These two follow scoping question B18 rather than B19.
  { code: "aadhaar", label: "Aadhaar authentication or e-KYC", fromScoping: false },
  { code: "commercial_messages", label: "Promotional SMS or calls", fromScoping: false },
];
export const BUSINESS_CODES = new Set(BUSINESS_ACTIVITIES.map((b) => b.code));
export const businessLabel = (code: string) => BUSINESS_ACTIVITIES.find((b) => b.code === code)?.label ?? code;
export const BUSINESS_BY_LABEL = new Map(BUSINESS_ACTIVITIES.map((b) => [b.label.toLowerCase(), b.code]));

// Whether the client does it: B19 answers, plus B18 for Aadhaar and promotional messages, plus an account
// aggregator licence for account aggregator data sharing. Undefined until B19 is answered (older engagements).
export function clientDoes(code: string, e: { businessActivities?: string[]; activeOverlays: string[]; licences?: string[] }): boolean | undefined {
  if (code === "aadhaar") return e.activeOverlays.includes("aadhaar_use");
  if (code === "commercial_messages") return e.activeOverlays.includes("commercial_comms");
  if (code === "aa_participant" && e.licences?.includes("rbi_account_aggregator")) return true;
  if (!e.businessActivities) return undefined;
  return e.businessActivities.includes(code);
}
