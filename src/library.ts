import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { LICENCE_CODES } from "./licences.js";
import { BUSINESS_CODES } from "./business.js";
import { CONDITION_KEYS, type Condition } from "./conditions.js";

export interface Control {
  id: string; name: string; outcome: string; test: string; evidence: string;
  applies_when: Condition;
}
export interface Obligation {
  id: string; name: string; provision: string; paired_controls: string[]; evidence: string;
  scope: "entity" | "activity";
  applies_when: Condition;
  interpretation_note?: string;
}
export interface Overlay {
  id: string; name: string; kind?: "data" | "sector" | "activity"; suggest_when: Condition;
  target_overrides: { controls: string[]; target: number; scope: Condition }[];
}
// A sectoral rule (RBI, SEBI, IRDAI, ...), imported from the Sector Rules Intake sheet.
export interface SectorRule {
  id: string;
  regulator: string;
  requirement: string;
  applies_to: string;
  data_covered: string;
  tested_at: "entity" | "activity" | "system";
  instrument: string;
  test: string;
  evidence: string;
  relationship: "stricter" | "same" | "tension";
  dpdpa_obligation: string;
  status: "in_force" | "draft" | "recommendation" | "superseded";
  effective_date?: string;
  last_verified?: string;
  new_data_category?: string;
  storage_scope: "primary" | "backups" | "mirrors" | "none";
  ambiguity?: string;
  overlays: string[];              // overlay ids, or "core" for every engagement
  dpdpa_ground?: string;
  retention?: Retention;           // from "Retention period (structured)"
  frequency?: Frequency;           // from "How often (structured)"
  licences?: string[];             // from "Licence codes": the rule applies only to clients holding one (v1.3.0+)
  business_activities?: string[];  // from "Business activity": only clients, and activities, that do one of these (v1.4.0+)
}

export type PeriodUnit = "hours" | "days" | "months" | "years";
export interface Period { amount: number; unit: PeriodUnit }
// How long a rule says data must (min) or may (max) be kept, or that a policy is needed, or that it must not be stored.
export interface Retention {
  kind: "min" | "max" | "policy" | "none";
  period?: Period;                 // absent for policy, none, or periods that are not a fixed length (e.g. a patient's lifetime)
  rolling?: boolean;
  trigger?: string;                // what starts the clock
  text: string;                    // the cell as written
}
// How often a rule says something must be done again.
export interface Frequency {
  every?: Period;
  events: string[];                // event-based triggers, e.g. "after major changes"
  covers?: string;
  text: string;
}

export interface Manifest {
  version: string; source_revision: string;
  targets: {
    high_risk_categories: string[];
    high_risk_includes_children: boolean;
    high_risk: { controls: string[]; target: number };
    baseline: { core_controls: string[]; core_target: number; other_target: number };
  };
}
export interface Library {
  manifest: Manifest;
  controls: Map<string, Control>;
  obligations: Map<string, Obligation>;
  overlays: Map<string, Overlay>;
  sectorRules: Map<string, SectorRule>;   // empty for libraries before v1.1.0
}

function load<T>(dir: string, file: string): T {
  return parse(readFileSync(join(dir, file), "utf8")) as T;
}

function validateCondition(cond: Condition, where: string): string[] {
  const errs: string[] = [];
  for (const [k, v] of Object.entries(cond ?? {})) {
    if (!CONDITION_KEYS.has(k)) errs.push(`${where}: unknown condition key "${k}"`);
    if (k === "any_of") (v as Condition[]).forEach((c, i) => errs.push(...validateCondition(c, `${where}.any_of[${i}]`)));
  }
  if (!cond || Object.keys(cond).length === 0) errs.push(`${where}: empty condition`);
  return errs;
}

// Loads a library version and refuses to return it if it is internally inconsistent.
export function loadLibrary(root: string, version: string): Library {
  const dir = join(root, `v${version}`);
  const manifest = load<Manifest>(dir, "manifest.yaml");
  if (manifest.version !== version) throw new Error(`Manifest version ${manifest.version} != folder ${version}`);

  const controls = load<Control[]>(dir, "controls.yaml");
  const obligations = load<Obligation[]>(dir, "obligations.yaml");
  const overlays = load<Overlay[]>(dir, "overlays.yaml");
  const sectorRules = existsSync(join(dir, "sector_rules.yaml")) ? load<SectorRule[]>(dir, "sector_rules.yaml") ?? [] : [];

  const errs: string[] = [];
  const dup = (ids: string[], kind: string) =>
    ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => errs.push(`Duplicate ${kind} ${id}`));
  dup(controls.map((c) => c.id), "control");
  dup(obligations.map((o) => o.id), "obligation");
  dup(overlays.map((o) => o.id), "overlay");

  const controlIds = new Set(controls.map((c) => c.id));
  const overlayIds = new Set(overlays.map((o) => o.id));
  for (const c of controls) errs.push(...validateCondition(c.applies_when, c.id));
  for (const o of obligations) {
    errs.push(...validateCondition(o.applies_when, o.id));
    if (o.scope !== "entity" && o.scope !== "activity") errs.push(`${o.id}: scope must be entity or activity`);
    for (const pc of o.paired_controls) if (!controlIds.has(pc)) errs.push(`${o.id}: unknown paired control ${pc}`);
    if (o.paired_controls.length === 0) errs.push(`${o.id}: no paired controls (design principle: every obligation has one)`);
    if (o.applies_when.overlay_active && !overlayIds.has(o.applies_when.overlay_active))
      errs.push(`${o.id}: unknown overlay ${o.applies_when.overlay_active}`);
  }
  for (const ov of overlays) {
    errs.push(...validateCondition(ov.suggest_when, `overlay ${ov.id}`));
    for (const t of ov.target_overrides) {
      t.controls.forEach((c) => { if (!controlIds.has(c)) errs.push(`overlay ${ov.id}: unknown control ${c}`); });
      if (t.target < 0 || t.target > 4) errs.push(`overlay ${ov.id}: target out of range`);
    }
  }
  dup(sectorRules.map((r) => r.id), "sector rule");
  const obligationIds = new Set(obligations.map((o) => o.id));
  for (const r of sectorRules) {
    if (!["entity", "activity", "system"].includes(r.tested_at)) errs.push(`${r.id}: tested_at must be entity, activity or system`);
    if (!obligationIds.has(r.dpdpa_obligation)) errs.push(`${r.id}: unknown DPDPA obligation ${r.dpdpa_obligation}`);
    if (!r.overlays?.length) errs.push(`${r.id}: no overlay`);
    for (const o of r.overlays ?? []) if (o !== "core" && !overlayIds.has(o)) errs.push(`${r.id}: unknown overlay ${o}`);
    if (!["in_force", "draft", "recommendation", "superseded"].includes(r.status)) errs.push(`${r.id}: unknown status ${r.status}`);
    for (const l of r.licences ?? []) if (!LICENCE_CODES.has(l)) errs.push(`${r.id}: unknown licence ${l}`);
    for (const b of r.business_activities ?? []) if (!BUSINESS_CODES.has(b)) errs.push(`${r.id}: unknown business activity ${b}`);
    if (r.retention && !["min", "max", "policy", "none"].includes(r.retention.kind)) errs.push(`${r.id}: unknown retention kind ${r.retention.kind}`);
    for (const p of [r.retention?.period, r.frequency?.every])
      if (p && (!(p.amount > 0) || !["hours", "days", "months", "years"].includes(p.unit))) errs.push(`${r.id}: bad period ${JSON.stringify(p)}`);
  }
  const t = manifest.targets;
  [...t.high_risk.controls, ...t.baseline.core_controls].forEach((c) => {
    if (!controlIds.has(c)) errs.push(`manifest targets: unknown control ${c}`);
  });
  if (errs.length) throw new Error(`Library v${version} invalid:\n  ${errs.join("\n  ")}`);

  return {
    manifest,
    controls: new Map(controls.map((c) => [c.id, c])),
    obligations: new Map(obligations.map((o) => [o.id, o])),
    overlays: new Map(overlays.map((o) => [o.id, o])),
    sectorRules: new Map(sectorRules.map((r) => [r.id, r])),
  };
}
