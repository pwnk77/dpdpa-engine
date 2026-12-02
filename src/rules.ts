// Enforcement of the playbook's discipline. These are the rules a spreadsheet cannot enforce.
import { retentionRecorded } from "./retention.js";
import type {
  ControlResult, ControlScore, Engagement, Evidence, EvidenceTier, ObligationResult,
  ObligationStatus, Register, Role,
} from "./types.js";
import { UNASSIGNED } from "./types.js";

// ---- Evidence caps (Part E.1 read with Part G.1) ----
// Highest control score each best-available evidence tier can support:
//   no evidence -> 0 (cannot be evidenced = absent)
//   tier 4 (client statement) -> 1 (G.1: cannot raise a score above 1)
//   tier 3 (walkthrough) / tier 2 (executed document) -> 2 ("Documented")
//   tier 1 (system-generated record) -> 4 (needed for "Operating" and "Monitored")
export const TIER_CAP: Record<EvidenceTier | "none", ControlScore> = { none: 0, 4: 1, 3: 2, 2: 2, 1: 4 };

export function bestTier(evidence: Evidence[]): EvidenceTier | "none" {
  if (evidence.length === 0) return "none";
  return Math.min(...evidence.map((e) => e.tier)) as EvidenceTier;
}

function evidenceFor(ids: string[], all: Evidence[], requirementId: string): Evidence[] {
  return ids
    .map((id) => all.find((e) => e.id === id))
    .filter((e): e is Evidence => !!e && e.requirementRef === requirementId);
}

export function effectiveControlScore(r: ControlResult, all: Evidence[]): { score: ControlScore; capped: boolean } {
  const cap = TIER_CAP[bestTier(evidenceFor(r.evidenceIds, all, r.controlId))];
  const score = Math.min(r.score, cap) as ControlScore;
  return { score, capped: score < r.score };
}

// G.1 rule: a tier 4 statement may open a work item but never closes one.
export function effectiveObligationStatus(r: ObligationResult, all: Evidence[]): { status: ObligationStatus | "not_applicable"; downgraded: boolean } {
  if (r.status !== "met" && r.status !== "partial") return { status: r.status, downgraded: false };
  const ev = evidenceFor(r.evidenceIds, all, r.obligationId);
  if (ev.some((e) => e.tier <= 3)) return { status: r.status, downgraded: false };
  return { status: "not_met", downgraded: true };
}

// ---- Role locks (Part A.2, E.1) ----

export class RuleViolation extends Error {}

export function assertCanRecordControl(r: ControlResult) {
  if (r.scoredByRole !== "technical_reviewer")
    throw new RuleViolation(`${r.controlId}/${r.systemId}: technical scores are set by the technical reviewer only (E.1); got ${r.scoredByRole}`);
}

export function assertCanRaiseControl(prev: ControlResult, next: ControlResult, role: Role) {
  if (next.score > prev.score && role !== "technical_reviewer")
    throw new RuleViolation(`${next.controlId}/${next.systemId}: only the technical reviewer may raise a technical score (E.1)`);
}

// ---- Library pinning (Part L.3) ----

export function assertVersion(e: Engagement) {
  const bad = [...e.obligationResults, ...e.controlResults].filter((r) => r.libraryVersion !== e.libraryVersion);
  if (bad.length)
    throw new RuleViolation(`${bad.length} result(s) scored against a library version other than ${e.libraryVersion} (L.3)`);
}

// ---- Phase 3 gate (Part A gate rule) ----

// Blockers stop Phase 3. Red flags (C.3) do not stop it; they are recorded as findings.
export interface GateReport { open: boolean; blockers: string[]; redFlags: string[] }

export function assessmentGate(reg: Register): GateReport {
  const blockers: string[] = [];
  const redFlags: string[] = [];
  if (reg.flows.length === 0) blockers.push("No flows mapped yet: there is nothing to test against");
  for (const f of reg.flows)
    if (f.validation === "silo_reported") blockers.push(`Flow ${f.id}${f.name ? ` (${f.name})` : ""} hasn't been checked against the client's records (C.4)`);
  const actIds = new Set(reg.activities.map((a) => a.id));
  for (const f of reg.flows) {
    if (f.activityId === UNASSIGNED) blockers.push(`Flow ${f.id}${f.name ? ` (${f.name})` : ""} isn't linked to a processing activity yet (C.3)`);
    else if (!actIds.has(f.activityId)) blockers.push(`Flow ${f.id} points to activity ${f.activityId}, which does not exist`);
  }
  for (const s of reg.systems)
    if (!s.dataClassification || s.dataClassification.length === 0)
      blockers.push(`System ${s.id} (${s.name}): the technical reviewer hasn't confirmed what data it holds`);

  for (const f of reg.flows)
    if (f.validation === "unmatched") redFlags.push(`Flow ${f.id}${f.name ? ` (${f.name})` : ""} didn't match the client's records`);
  for (const a of reg.activities) {
    if (!reg.flows.some((f) => f.activityId === a.id && f.systems.length > 0))
      redFlags.push(`Activity ${a.id} (${a.name}) has no system holding its data`);
    if (a.lawfulBasis === "unknown") redFlags.push(`Activity ${a.id} (${a.name}) has no lawful basis yet`);
    if (!retentionRecorded(a.retention)) redFlags.push(`Activity ${a.id} (${a.name}) has no retention period recorded (OB-08)`);
  }
  for (const f of reg.flows)
    if (f.type === "5") redFlags.push(`Flow ${f.id}${f.name ? ` (${f.name})` : ""} is type 5 (kept and deleted), which is retired: record retention on its activity, then delete the flow`);
  for (const s of reg.systems)
    if (!reg.flows.some((f) => f.systems.includes(s.id))) redFlags.push(`System ${s.id} (${s.name}) isn't used by any flow`);
  return { open: blockers.length === 0, blockers, redFlags };
}
