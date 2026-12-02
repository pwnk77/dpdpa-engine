// Licences, authorisations and registrations asked about in scoping (B17). A sector rule can name the
// licences it binds; it then applies only to clients holding one of them (library v1.3.0 onwards).
export interface Licence { code: string; label: string; regulator: string; overlay: string }

export const LICENCES: Licence[] = [
  { code: "rbi_commercial_bank", label: "Commercial bank", regulator: "RBI", overlay: "banks" },
  { code: "rbi_small_finance_bank", label: "Small finance bank", regulator: "RBI", overlay: "banks" },
  { code: "rbi_payments_bank", label: "Payments bank", regulator: "RBI", overlay: "banks" },
  { code: "rbi_urban_cooperative_bank", label: "Urban co-operative bank", regulator: "RBI", overlay: "banks" },
  { code: "rbi_aifi", label: "AIFI", regulator: "RBI", overlay: "banks" },
  { code: "rbi_nbfc_base", label: "NBFC base layer", regulator: "RBI", overlay: "nbfc_aa" },
  { code: "rbi_nbfc_middle", label: "NBFC middle layer", regulator: "RBI", overlay: "nbfc_aa" },
  { code: "rbi_nbfc_upper", label: "NBFC upper layer", regulator: "RBI", overlay: "nbfc_aa" },
  { code: "rbi_nbfc_top", label: "NBFC top layer", regulator: "RBI", overlay: "nbfc_aa" },
  { code: "rbi_account_aggregator", label: "Account aggregator", regulator: "RBI", overlay: "nbfc_aa" },
  { code: "rbi_credit_information_company", label: "Credit information company", regulator: "RBI", overlay: "banks" },
  { code: "rbi_payment_system", label: "Payment system operator", regulator: "RBI", overlay: "payments" },
  { code: "sebi_stock_broker", label: "Stock broker", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_depository_participant", label: "Depository participant", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_amc_mutual_fund", label: "AMC / mutual fund", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_kra", label: "KRA", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_rta", label: "RTA", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_investment_adviser", label: "Investment adviser", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_research_analyst", label: "Research analyst", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_portfolio_manager", label: "Portfolio manager", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_aif", label: "AIF", regulator: "SEBI", overlay: "securities" },
  { code: "sebi_mii", label: "MII", regulator: "SEBI", overlay: "securities" },
  { code: "irdai_insurer", label: "Insurer", regulator: "IRDAI", overlay: "insurance" },
  { code: "irdai_intermediary", label: "Insurance intermediary", regulator: "IRDAI", overlay: "insurance" },
  { code: "dot_telecom_licence", label: "Telecom licence or authorisation", regulator: "DoT", overlay: "telecom" },
  { code: "healthcare_provider", label: "Healthcare provider", regulator: "Health", overlay: "healthcare" },
  { code: "virtual_asset_service_provider", label: "Virtual asset service provider", regulator: "FIU-IND", overlay: "virtual_assets" },
];
// A rule binding entities scoping does not ask about (e.g. research bodies receiving SEBI data).
export const NO_LISTED_LICENCE = "none_listed";

export const LICENCE_CODES = new Set([...LICENCES.map((l) => l.code), NO_LISTED_LICENCE]);
export const licenceLabel = (code: string) =>
  code === NO_LISTED_LICENCE ? "No listed licence" : (l => l ? `${l.regulator}: ${l.label}` : code)(LICENCES.find((x) => x.code === code));
export const LICENCE_BY_LABEL = new Map<string, string>([
  ...LICENCES.map((l) => [l.label.toLowerCase(), l.code] as [string, string]),
  ["no listed licence", NO_LISTED_LICENCE],
]);
