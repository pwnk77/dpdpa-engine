// Part I scoring rubric, made deterministic (spec fixes 2 and 3).
import { evaluate, type Scope } from "./conditions.js";
import type { Library } from "./library.js";
import { SENSITIVE_CATEGORIES, type ObligationStatus } from "./types.js";

// ---- Targets (Part E.2 note + overlay raises) ----

export function isHighRisk(lib: Library, scope: Scope): boolean {
  const t = lib.manifest.targets;
  return evaluate({ data_category_in: t.high_risk_categories }, scope) ||
    (t.high_risk_includes_children && evaluate({ children: true }, scope));
}

export function targetFor(lib: Library, controlId: string, systemScope: Scope, activeOverlays: string[]): number {
  const t = lib.manifest.targets;
  let target: number;
  if (isHighRisk(lib, systemScope) && t.high_risk.controls.includes(controlId)) target = t.high_risk.target;
  else if (t.baseline.core_controls.includes(controlId)) target = t.baseline.core_target;
  else target = t.baseline.other_target;
  for (const id of activeOverlays) {
    for (const o of lib.overlays.get(id)?.target_overrides ?? [])
      if (o.controls.includes(controlId) && evaluate(o.scope, systemScope)) target = Math.max(target, o.target);
  }
  return target;
}

// ---- Likelihood (spec fix 2) ----
// Inputs: the obligation status (if any) and the paired control readings that apply.
// Weakest link: the lowest effective score among paired controls decides the control limb.

export interface ControlReading { controlId: string; systemId: string; score: number; target: number }

export interface LikelihoodResult { value: 1 | 2 | 3 | 4; reasons: string[] }

const STATUS_L: Record<ObligationStatus, 1 | 2 | 3 | 4> = { met: 1, partial: 2, not_met: 3, unknown: 4 };

export function likelihood(status: ObligationStatus | undefined, readings: ControlReading[]): LikelihoodResult {
  const reasons: string[] = [];
  let statusL: 1 | 2 | 3 | 4 = 1;
  if (status) { statusL = STATUS_L[status]; reasons.push(`Obligation ${status} -> ${statusL}`); }

  const below = readings.filter((r) => r.score < r.target);
  let controlL: 1 | 2 | 3 | 4 = 1;
  let weakest: ControlReading | undefined;
  if (below.length) {
    weakest = below.reduce((a, b) => (b.score < a.score ? b : a));
    controlL = weakest.score <= 2 ? 3 : 2;
    reasons.push(`Weakest paired control ${weakest.controlId} on ${weakest.systemId}: ${weakest.score} vs target ${weakest.target} -> ${controlL}`);
  } else if (readings.length) {
    reasons.push(`All ${readings.length} paired control reading(s) at or above target -> 1`);
  }

  let value = Math.max(statusL, controlL) as 1 | 2 | 3 | 4;
  // "Almost certain": obligation and paired control both absent (score 0-1 is absent per E.1).
  const minScore = readings.length ? Math.min(...readings.map((r) => r.score)) : undefined;
  if (status === "not_met" && minScore !== undefined && minScore <= 1) {
    value = 4;
    reasons.push(`Obligation not met and a paired control is absent (score ${minScore}) -> 4`);
  }
  return { value, reasons };
}

// ---- Impact (spec fix 3): base from register fields + fixed escalators ----

export type ImpactEscalator =
  | "processor_without_contract" | "channel_wide_failure" | "unauthorised_exposure" | "systemic";

const ESCALATOR_FLOOR: Record<ImpactEscalator, 3 | 4> = {
  processor_without_contract: 3,
  channel_wide_failure: 3,
  unauthorised_exposure: 4,
  systemic: 4,
};

const BUSINESS_CONTACT_PRINCIPALS = new Set(["b2b_contacts", "prospects"]);

export interface ImpactResult { base: 1 | 2 | 3 | 4; value: 1 | 2 | 3 | 4; reasons: string[] }

// companyWide: for gaps tested once for the whole organisation, children's data counts only where it is confirmed.
// An "unknown" on one flow shouldn't set the impact of every company-wide gap; it is named so it gets resolved.
export function impact(scope: Scope, escalators: ImpactEscalator[], companyWide = false): ImpactResult {
  const reasons: string[] = [];
  let base: 1 | 2 | 3 | 4;
  const confirmedChildren = scope.flows.some((f) => f.children === "yes") || scope.activities.some((a) => a.dataPrincipalCategories.includes("children"));
  const unknownFlows = scope.flows.filter((f) => f.children === "unknown");
  if (companyWide ? confirmedChildren : evaluate({ children: true }, scope)) {
    base = 4; reasons.push(companyWide ? "Children's data confirmed in the register -> 4" : "Children's data in scope (or not ruled out) -> 4");
  }
  else if (evaluate({ data_category_in: SENSITIVE_CATEGORIES }, scope)) { base = 3; reasons.push("Financial, health, biometric or government ID data -> 3"); }
  else {
    const onlyBusiness = scope.activities.length > 0 &&
      scope.activities.every((a) => a.dataPrincipalCategories.every((p) => BUSINESS_CONTACT_PRINCIPALS.has(p)));
    const atScale = evaluate({ volume_at_least: "100k-1M" }, scope);
    if (onlyBusiness && !atScale) { base = 1; reasons.push("Business contact data only, under 100k -> 1"); }
    else { base = 2; reasons.push("Individuals' data resolvable to persons, or 100k+ -> 2"); }
  }
  if (companyWide && !confirmedChildren && unknownFlows.length)
    reasons.push(`Children's data not ruled out on ${unknownFlows.map((f) => f.name ?? f.id).join(", ")}; confirm it, as children's data would raise this to 4`);
  let value = base;
  for (const e of escalators) {
    if (ESCALATOR_FLOOR[e] > value) {
      value = ESCALATOR_FLOOR[e];
      reasons.push(`Escalator ${e} -> ${value}`);
    }
  }
  return { base, value, reasons };
}

// ---- Bands (Part I.3) ----

export type Band = "Critical" | "High" | "Medium" | "Low";

export function band(score: number): { band: Band; horizon: string } {
  if (score >= 12) return { band: "Critical", horizon: "0-30 days" };
  if (score >= 8) return { band: "High", horizon: "30-90 days" };
  if (score >= 4) return { band: "Medium", horizon: "90-180 days" };
  return { band: "Low", horizon: "180-365 days" };
}
