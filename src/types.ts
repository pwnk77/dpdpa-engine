// Domain model for the DPDPA Implementation Playbook.
// Field names follow Part D (register) and Part G (evidence).

export type FlowType = "1a" | "1b" | "2" | "3a" | "3b" | "3c" | "3d" | "4" | "5" | "6";

export type DataCategory =
  | "identity" | "contact" | "financial" | "health" | "location"
  | "biometric" | "behavioural" | "government_id" | "device_permissions" | "other";

export const SENSITIVE_CATEGORIES: DataCategory[] = ["financial", "health", "biometric", "government_id"];

export type VolumeBand = "<1k" | "1k-100k" | "100k-1M" | ">1M";
export type TriState = "yes" | "no" | "unknown";
export type LawfulBasis = "consent" | `s7(${"a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i"})`;
export type ValidationStatus = "silo_reported" | "reconciled" | "unmatched";
export type CounterpartyRole =
  | "processor" | "data_fiduciary" | "government" | "consent_manager" | "intra_group" | "silo";

export type Role = "partner" | "associate" | "technical_reviewer" | "engagement_manager" | "client_lead";

// ---- Register (Part D) ----

// The activity holds what is its own: purpose, lawful basis, data principals, owner.
// Its data categories and silos are worked out from its flows (src/register.ts), never typed twice.
export interface ProcessingActivity {
  id: string;                      // PA-###
  name: string;
  lawfulBasis: LawfulBasis | "unknown";
  dataPrincipalCategories: string[]; // customers, employees, prospects, children, b2b_contacts ...
  owner: string;
  /** @deprecated v0.7: derived from flows. Kept only so older files load. */
  dataCategories?: DataCategory[];
  /** @deprecated v0.7: derived from flows. Kept only so older files load. */
  silos?: string[];
  retention?: ActivityRetention;   // v0.12: how long this activity's data is kept, recorded once here
  businessActivities?: string[];   // v0.19: tags such as digital_lending, so rules for that business reach only this activity
}

export type RetentionUnit = "days" | "months" | "years";
export type DeletionMethod = "hard_delete" | "anonymise" | "archive" | "physical_destruction" | "none";
// How long an activity keeps its data, and how it gets rid of it (s. 8(7), OB-08).
export interface ActivityRetention {
  period?: { amount: number; unit: RetentionUnit };
  untilPurposeEnds?: boolean;      // no fixed period: kept while the purpose lasts; the trigger says what ends it
  trigger?: string;                // what starts the clock, e.g. "end of employment"
  legalHold?: { law: string; period?: { amount: number; unit: RetentionUnit } }; // a law requiring it to be kept longer
  deletionMethod?: DeletionMethod;
  note?: string;                   // anything else, including retention carried over from flows in v0.12
}

// A flow recorded in discovery before anyone has decided which activity it serves (C.3).
// Allowed while mapping; blocks the Phase 3 gate.
export const UNASSIGNED = "UNASSIGNED";

export interface Counterparty {
  id: string;                      // CP-###
  name: string;
  role: CounterpartyRole;
  country?: string;                // ISO code; "IN" for India
}

export interface Flow {
  id: string;                      // SILO-TYPE-###
  name?: string;                   // what the flow is, e.g. "Bank details for salary"; required for new flows
  silo: string;
  type: FlowType;
  activityId: string;              // PA-### or UNASSIGNED
  source: string;                  // silo name, counterparty id, or "data_principal"
  destination: string;
  counterpartyId?: string;
  contractRef?: string | "none";
  dataCategories: DataCategory[];
  children: TriState;
  volume: VolumeBand;
  retentionException?: string;     // v0.12: only where this copy is kept differently from the activity (backups, vendor copies)
  /** @deprecated v0.12: retention lives on the activity. Moved there when an older file loads. */
  retention?: string;
  /** @deprecated v0.12: as above. */
  deletionMethod?: "hard_delete" | "anonymise" | "archive" | "none";
  systems: string[];
  validation: ValidationStatus;
}

export interface System {
  id: string;                      // SYS-###
  name: string;
  owner: string;
  hostingRegion?: string;          // ISO code: primary storage
  backupRegion?: string;           // ISO code: where backups are kept (several sector rules reach backups)
  replicaRegions?: string[];       // ISO codes: mirror or replica copies
  vendorCounterpartyId?: string;
  dataClassification?: DataCategory[]; // must be set before assessment (gate)
}

export interface Register {
  activities: ProcessingActivity[];
  flows: Flow[];
  systems: System[];
  counterparties: Counterparty[];
}

// ---- Evidence (Part G) ----

export type EvidenceTier = 1 | 2 | 3 | 4;

export interface Evidence {
  id: string;                      // EV-###
  requirementRef: string;          // OB-## or DP-T##
  location: string;                // where the artefact is (a link or path), or "Attached file"
  tier: EvidenceTier;
  periodStart?: string;
  periodEnd?: string;
  inspectedBy: string;
  inspectedOn: string;
  shows: string;
  limitation?: string;
  file?: EvidenceFile;             // v0.18: an uploaded copy, kept in data/evidence/<engagement>/
}

export interface EvidenceFile {
  name: string;                    // as uploaded
  stored: string;                  // file name in data/evidence/<engagement>/
  size: number;                    // bytes
  type: string;                    // MIME type
  sha256: string;                  // fingerprint taken at upload, to show the file hasn't changed since
  uploadedOn: string;              // YYYY-MM-DD
}

// ---- Test results (spec fix 1: results are atomic; gaps are derived) ----

export type ObligationStatus = "met" | "partial" | "not_met" | "unknown";

// Entity-level obligations are recorded once, against this pseudo-activity.
export const ENTITY = "ENTITY";

// Also holds sector rule results: obligationId is then the rule ID (RBI011), and activityId the
// subject the rule is tested at: ENTITY, an activity or a system.
export interface ObligationResult {
  obligationId: string;
  activityId: string;              // PA-###, SYS-### (sector rules tested per system) or ENTITY
  status: ObligationStatus | "not_applicable";   // not_applicable: sector rules only, with a reason
  naReason?: string;
  note?: string;                   // v0.14: the assessor's finding: what was seen and what needs fixing
  evidenceIds: string[];
  recordedBy: string;
  libraryVersion: string;
}

export type ControlScore = 0 | 1 | 2 | 3 | 4;

export interface ControlResult {
  controlId: string;
  systemId: string;
  score: ControlScore;             // as recorded by the reviewer, before evidence cap
  evidenceIds: string[];
  scoredBy: string;
  scoredByRole: Role;
  libraryVersion: string;
  note?: string;                   // v0.14: the assessor's finding
}

// ---- Impact escalators set by reviewers (spec fix 3) ----

export type Escalator = "channel_wide_failure" | "unauthorised_exposure";
export interface EscalatorRecord {
  gapKey: string;
  escalator: Escalator;
  setBy: string;                   // role
  who?: string;                    // v0.15: the person's name
  reason?: string;                 // v0.15: required when set at the scoring workshop
  setOn?: string;                  // v0.15: YYYY-MM-DD
}

// ---- Open questions: ambiguities recorded, not hidden ----

export interface OpenQuestion {
  id: string;                      // OQ-###
  question: string;
  kind: "legal_interpretation" | "factual" | "client_decision";
  links: string[];                 // record IDs (PA-001, SYS-002, DP-T09, OB-07) or gap keys (OB-07|ENTITY)
  assumption: string;              // what scoring assumes until resolved
  owner: string;
  status: "open" | "resolved";
  resolution?: string;
  raisedBy: string;
  raisedOn: string;
  resolvedOn?: string;
}

// Who the client is, kept on the engagement and editable from the app.
export interface ClientProfile {
  legalName?: string;
  cin?: string;                    // corporate identity number
  registeredAddress?: string;
  sector?: string;
  dpoName?: string;                // DPO or person answering data principals (s. 8(9))
  dpoEmail?: string;
  clientLead?: string;             // client's project lead (Part A.2)
  partner?: string;                // engagement partner
  startDate?: string;              // YYYY-MM-DD
  targetDate?: string;
  notes?: string;
}

// ---- People ----
// The team is firm-wide; roles are given per engagement, so one person can be partner on one
// client and technical reviewer on another. What each role may do is fixed by the playbook.
export interface Person {
  id: string;                      // P-###
  name: string;
  email?: string;
  isAdmin: boolean;                // manages the team and can open every engagement
  active: boolean;                 // inactive people stay in logs but can't be chosen
}

export interface Member { personId: string; roles: Role[] }

export interface Engagement {
  id: string;
  client: string;
  libraryVersion: string;
  activeOverlays: string[];
  licences?: string[];             // B17 answers from v1.3.0 scoping; absent until scoping is answered on v1.3.0
  businessActivities?: string[];   // B19 answers from v1.4.0 scoping: what the client does (digital lending, credit cards...)
  includeUnverified?: boolean;     // v0.19: sector rules with no "last verified" date are left out unless the partner switches them on
  register: Register;
  evidence: Evidence[];
  obligationResults: ObligationResult[];
  controlResults: ControlResult[];
  escalators: EscalatorRecord[];
  workshop?: { signedOffBy: string; signedOffOn: string; changedSince?: boolean }; // v0.15: scoring workshop sign-off
  openQuestions?: OpenQuestion[];
  profile?: ClientProfile;
  members?: Member[];
}
