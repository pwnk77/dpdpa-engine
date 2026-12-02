// A small fictional client used by the tests and the demo run.
import type { ControlResult, Engagement, Evidence, ObligationResult } from "../src/types.js";

export const V = "1.0.0";

export function sampleEngagement(): Engagement {
  return {
    id: "ENG-001",
    client: "Acme Retail Pvt Ltd (fictional)",
    libraryVersion: V,
    activeOverlays: ["employee", "cross_border"],
    register: {
      activities: [
        { id: "PA-001", name: "Order fulfilment", lawfulBasis: "s7(a)", dataPrincipalCategories: ["customers"],
          dataCategories: ["identity", "contact", "location"], silos: ["Sales", "Ops"], owner: "Head of Ops",
          retention: { period: { amount: 3, unit: "years" }, trigger: "delivery of the order", deletionMethod: "hard_delete" } },
        { id: "PA-002", name: "Email marketing", lawfulBasis: "consent", dataPrincipalCategories: ["customers"],
          dataCategories: ["contact", "behavioural"], silos: ["Marketing"], owner: "CMO" },
        { id: "PA-003", name: "Payroll", lawfulBasis: "s7(i)", dataPrincipalCategories: ["employees"],
          dataCategories: ["identity", "financial", "government_id"], silos: ["HR", "Finance"], owner: "CHRO",
          retention: { period: { amount: 1, unit: "years" }, trigger: "end of employment", legalHold: { law: "tax and labour law record-keeping", period: { amount: 8, unit: "years" } }, deletionMethod: "anonymise" } },
      ],
      systems: [
        { id: "SYS-001", name: "Storefront DB", owner: "CTO", hostingRegion: "IN", dataClassification: ["identity", "contact", "location"] },
        { id: "SYS-002", name: "CRM", owner: "CMO", hostingRegion: "US", vendorCounterpartyId: "CP-001", dataClassification: ["contact", "behavioural"] },
        { id: "SYS-003", name: "HRMS", owner: "CHRO", hostingRegion: "IN", vendorCounterpartyId: "CP-002", dataClassification: ["identity", "financial", "government_id"] },
      ],
      counterparties: [
        { id: "CP-001", name: "CRM SaaS Inc", role: "processor", country: "US" },
        { id: "CP-002", name: "PayrollCo", role: "processor", country: "IN" },
      ],
      flows: [
        { id: "SALES-1A-001", name: "Delivery details at checkout", silo: "Sales", type: "1a", activityId: "PA-001", source: "data_principal", destination: "Sales",
          dataCategories: ["identity", "contact", "location"], children: "no", volume: "100k-1M", systems: ["SYS-001"], validation: "reconciled" },
        { id: "MKT-1A-001", name: "Newsletter sign-up", silo: "Marketing", type: "1a", activityId: "PA-002", source: "data_principal", destination: "Marketing",
          dataCategories: ["contact", "behavioural"], children: "no", volume: "100k-1M", systems: ["SYS-002"], validation: "reconciled" },
        { id: "MKT-3A-001", name: "Mailing list to CRM vendor", silo: "Marketing", type: "3a", activityId: "PA-002", source: "Marketing", destination: "CP-001",
          counterpartyId: "CP-001", contractRef: "MSA 2024 cl. 9", dataCategories: ["contact", "behavioural"], children: "no",
          volume: "100k-1M", systems: ["SYS-002"], validation: "reconciled" },
        { id: "HR-3A-001", name: "Salary and tax details to payroll provider", silo: "HR", type: "3a", activityId: "PA-003", source: "HR", destination: "CP-002",
          counterpartyId: "CP-002", contractRef: "none", dataCategories: ["identity", "financial", "government_id"], children: "no",
          volume: "<1k", systems: ["SYS-003"], validation: "reconciled" },
      ],
    },
    evidence: [],
    obligationResults: [],
    controlResults: [],
    escalators: [],
  };
}

let ev = 0;
export function addEvidence(e: Engagement, requirementRef: string, tier: 1 | 2 | 3 | 4): string {
  const id = `EV-${String(++ev).padStart(3, "0")}`;
  const item: Evidence = { id, requirementRef, location: `vault://${id}`, tier, inspectedBy: "TR", inspectedOn: "2026-11-29", shows: "test" };
  e.evidence.push(item);
  return id;
}

export function ob(e: Engagement, obligationId: string, activityId: string, status: ObligationResult["status"], tier?: 1 | 2 | 3 | 4) {
  const evidenceIds = tier ? [addEvidence(e, obligationId, tier)] : [];
  e.obligationResults.push({ obligationId, activityId, status, evidenceIds, recordedBy: "Assoc", libraryVersion: V });
}

export function ctl(e: Engagement, controlId: string, systemId: string, score: ControlResult["score"], tier?: 1 | 2 | 3 | 4) {
  const evidenceIds = tier ? [addEvidence(e, controlId, tier)] : [];
  e.controlResults.push({ controlId, systemId, score, evidenceIds, scoredBy: "TR", scoredByRole: "technical_reviewer", libraryVersion: V });
}
