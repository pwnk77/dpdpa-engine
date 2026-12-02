// Spec fix 1: test results are atomic (obligation x activity or entity, control x system).
// Gaps are derived from them and cross-linked; nothing is entered twice.
import { retentionHint } from "./retention.js";
import { businessLabel, clientDoes } from "./business.js";
import { activityScope, evaluate, registerScope, systemScope } from "./conditions.js";
import type { Library, SectorRule } from "./library.js";
import { basisLabel } from "./bases.js";
import { assertCanRecordControl, assertVersion, effectiveControlScore, effectiveObligationStatus } from "./rules.js";
import {
  band, impact, likelihood, targetFor, type Band, type ControlReading, type ImpactEscalator,
} from "./scoring.js";
import { ENTITY, UNASSIGNED, type Engagement, type ObligationStatus } from "./types.js";

export interface Gap {
  key: string;                         // OB-06|ENTITY, OB-01|PA-001, DP-T01|SYS-002 or RBI011|SYS-002
  kind: "obligation" | "control" | "sector";
  scope: "entity" | "activity" | "system";
  requirementId: string;
  subjectId: string;                   // ENTITY, activity or system
  finding: string;
  likelihood: number;
  impact: number;
  score: number;
  band: Band;
  horizon: string;
  reasons: string[];                   // shown in the scoring workshop
  escalators: ImpactEscalator[];
  linked: string[];                    // cross-referenced gap or result keys
  provisional: boolean;                // true if a paired control was not assessed
  openQuestions: string[];             // OQ ids whose assumption this gap rests on
  advisory?: boolean;                  // sector rule that is a draft or a recommendation: not counted in risk totals
  regulator?: string;
}

export interface SectorHint { key: string; kind: "region" | "consent" | "retention"; text: string }

export interface SectorApplicability {
  subjects: string[];                               // where the rule is tested
  notApplicable: { subject: string; reason: string; auto?: boolean }[];   // auto: excluded by business-activity tags, not by a reviewer
}

export interface CoverageItem { key: string; reason: string }

export interface Applicability { scope: "entity" | "activity"; applies: boolean; subjects: string[] }

export interface Assessment {
  gaps: Gap[];
  openObligations: { key: string; note: string }[];  // met on paper, paired control below target (F.2 step 6)
  notAssessed: CoverageItem[];                       // applicable but no result recorded
  adjustments: string[];                             // evidence caps and downgrades applied
  obligationStatus: Map<string, ObligationStatus>;   // effective status per key
  applicability: Map<string, Applicability>;         // per obligation
  sectorApplicability: Map<string, SectorApplicability>; // per active sector rule
  sectorStatus: Map<string, ObligationStatus>;       // effective status per rule|subject
  hints: SectorHint[];                               // facts in the register a reviewer should look at
  coverage: { tested: number; total: number };       // applicable tests with a result, of all applicable tests
  hiddenUnverified: string[];                        // sector rules left out because no one has verified them yet
}

// A rule is live for an engagement when one of its overlays is active (or it is core) and it is not superseded.
// A rule with licence codes applies only to clients holding one of them. Until the client's licences are known
// (older engagements, or scoping not yet answered on v1.3.0), it falls back to its overlay.
export function ruleActive(rule: SectorRule, activeOverlays: string[], licences?: string[], e?: Parameters<typeof clientDoes>[1]): boolean {
  if (rule.status === "superseded") return false;
  const byLicence = rule.licences?.length && licences ? rule.licences.some((l) => licences.includes(l))
    : rule.overlays.includes("core") || rule.overlays.some((o) => activeOverlays.includes(o));
  if (!byLicence) return false;
  // A rule for a business activity needs the client to do it. Unknown (B19 not answered yet) leaves it in.
  if (rule.business_activities?.length && e) {
    const does = rule.business_activities.map((b) => clientDoes(b, e));
    if (does.every((d) => d === false)) return false;
  }
  return true;
}

const firstSentence = (s: string, max = 90) => {
  const one = s.replace(/\s+/g, " ").split(/(?<=[.;])\s/)[0];
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one.replace(/[.;]$/, "");
};

const STATUS_ORDER: ObligationStatus[] = ["met", "partial", "not_met", "unknown"];

export function assess(e: Engagement, lib: Library): Assessment {
  assertVersion(e);
  e.controlResults.forEach(assertCanRecordControl);

  const reg = e.register;
  const ov = e.activeOverlays;
  const gaps: Gap[] = [];
  const openObligations: Assessment["openObligations"] = [];
  const notAssessed: CoverageItem[] = [];
  const adjustments: string[] = [];
  const flagsFor = (key: string) => e.escalators.filter((x) => x.gapKey === key).map((x) => x.escalator as ImpactEscalator);

  // ---- 1. Control readings per system ----
  const readings = new Map<string, ControlReading>(); // key control|system
  const controlApplies = new Map<string, boolean>();
  for (const sys of reg.systems) {
    const scope = systemScope(reg, sys.id, ov);
    for (const c of lib.controls.values()) {
      const key = `${c.id}|${sys.id}`;
      const applies = evaluate(c.applies_when, scope);
      controlApplies.set(key, applies);
      if (!applies) continue;
      const target = targetFor(lib, c.id, scope, ov);
      const r = e.controlResults.find((x) => x.controlId === c.id && x.systemId === sys.id);
      if (!r) { notAssessed.push({ key, reason: "Control applies but has no recorded score" }); continue; }
      const eff = effectiveControlScore(r, e.evidence);
      if (eff.capped) adjustments.push(`${key}: score ${r.score} capped to ${eff.score} by evidence tier (E.1/G.1)`);
      readings.set(key, { controlId: c.id, systemId: sys.id, score: eff.score, target });
    }
  }

  // ---- 2. Obligation results: once for the entity, or per activity ----
  const obligationStatus = new Map<string, ObligationStatus>();
  const applicability = new Map<string, Applicability>();
  const record = (obId: string, subject: string) => {
    const key = `${obId}|${subject}`;
    const r = e.obligationResults.find((x) => x.obligationId === obId && x.activityId === subject);
    if (!r) { notAssessed.push({ key, reason: "Obligation applies but has no recorded result" }); return; }
    const eff = effectiveObligationStatus(r, e.evidence);
    if (eff.status === "not_applicable") {
      // Applicability of DPDPA obligations comes from the register, never from a reviewer's say-so.
      adjustments.push(`${key}: "not applicable" ignored; a DPDPA obligation's applicability comes from the register`);
      notAssessed.push({ key, reason: "Obligation applies but has no recorded result" });
      return;
    }
    if (eff.downgraded) adjustments.push(`${key}: ${r.status} downgraded to not_met (no tier 1-3 evidence, G.1)`);
    obligationStatus.set(key, eff.status);
  };
  for (const ob of lib.obligations.values()) {
    if (ob.scope === "entity") {
      const applies = evaluate(ob.applies_when, registerScope(reg, ov));
      applicability.set(ob.id, { scope: "entity", applies, subjects: applies ? [ENTITY] : [] });
      if (applies) record(ob.id, ENTITY);
    } else {
      const acts = reg.activities.filter((a) => evaluate(ob.applies_when, activityScope(reg, a.id, ov))).map((a) => a.id);
      applicability.set(ob.id, { scope: "activity", applies: acts.length > 0, subjects: acts });
      acts.forEach((a) => record(ob.id, a));
    }
  }

  // Paired control readings: on the activity's systems, or on every system for an entity-level obligation.
  const pairedReadings = (obId: string, subject: string) => {
    const sysIds = subject === ENTITY
      ? reg.systems.map((s) => s.id)
      : [...new Set(reg.flows.filter((f) => f.activityId === subject).flatMap((f) => f.systems))];
    const out: ControlReading[] = [];
    let missing = false;
    for (const cid of lib.obligations.get(obId)!.paired_controls)
      for (const sid of sysIds) {
        const k = `${cid}|${sid}`;
        if (!controlApplies.get(k)) continue;
        const rd = readings.get(k);
        if (rd) out.push(rd); else missing = true;
      }
    return { readings: out, missing };
  };

  // ---- 3. Obligation gaps ----
  for (const [key, status] of obligationStatus) {
    const [obId, subject] = key.split("|");
    const ob = lib.obligations.get(obId)!;
    const { readings: rds, missing } = pairedReadings(obId, subject);
    const belowKeys = rds.filter((r) => r.score < r.target).map((r) => `${r.controlId}|${r.systemId}`);

    if (status === "met") {
      if (belowKeys.length)
        openObligations.push({ key, note: `Met on paper; paired control(s) below target: ${belowKeys.join(", ")}. Not closed (F.2 step 6).` });
      continue;
    }

    const esc = new Set<ImpactEscalator>(flagsFor(key));
    if (obId === "OB-12" && reg.flows.some((f) => f.activityId === subject && f.type === "3a" && (!f.contractRef || f.contractRef === "none")))
      esc.add("processor_without_contract");
    // Systemic: an activity-level obligation failing for every activity it applies to.
    // Entity-level obligations are already one row for the whole organisation.
    if (ob.scope === "activity") {
      const acts = applicability.get(obId)!.subjects;
      if (acts.length >= 2 && acts.every((a) => {
        const s = obligationStatus.get(`${obId}|${a}`);
        return s === "not_met" || s === "unknown";
      })) esc.add("systemic");
    }

    const L = likelihood(status, rds);
    const I = impact(subject === ENTITY ? registerScope(reg, ov) : activityScope(reg, subject, ov), [...esc], subject === ENTITY);
    const score = L.value * I.value;
    gaps.push({
      key, kind: "obligation", scope: ob.scope, requirementId: obId, subjectId: subject,
      finding: `${ob.name}: ${status.replace("_", " ")} ${subject === ENTITY ? "for the organisation" : `for ${subject}`}`,
      likelihood: L.value, impact: I.value, score, ...band(score),
      reasons: [...L.reasons, ...I.reasons], escalators: [...esc], linked: belowKeys, provisional: missing, openQuestions: [],
    });
  }

  // ---- 4. Control gaps ----
  for (const [key, rd] of readings) {
    if (rd.score >= rd.target) continue;
    const actIds = new Set(reg.flows.filter((f) => f.systems.includes(rd.systemId)).map((f) => f.activityId));
    const linked: string[] = [];
    let worst: ObligationStatus | undefined;
    for (const ob of lib.obligations.values()) {
      if (!ob.paired_controls.includes(rd.controlId)) continue;
      const subjects = ob.scope === "entity" ? [ENTITY] : [...actIds];
      for (const a of subjects) {
        const s = obligationStatus.get(`${ob.id}|${a}`);
        if (!s) continue;
        linked.push(`${ob.id}|${a}`);
        if (!worst || STATUS_ORDER.indexOf(s) > STATUS_ORDER.indexOf(worst)) worst = s;
      }
    }
    const esc = flagsFor(key);
    const L = likelihood(worst, [rd]);
    const I = impact(systemScope(reg, rd.systemId, ov), esc);
    const score = L.value * I.value;
    gaps.push({
      key, kind: "control", scope: "system", requirementId: rd.controlId, subjectId: rd.systemId,
      finding: `${lib.controls.get(rd.controlId)!.name}: ${rd.score} vs target ${rd.target} on ${rd.systemId}`,
      likelihood: L.value, impact: I.value, score, ...band(score),
      reasons: [...L.reasons, ...I.reasons], escalators: esc, linked, provisional: false, openQuestions: [],
    });
  }

  // ---- 5. Sector rules: tested where they apply; a reviewer may rule a subject out, with a reason ----
  const sectorApplicability = new Map<string, SectorApplicability>();
  const sectorStatus = new Map<string, ObligationStatus>();
  const hiddenUnverified: string[] = [];
  const hints: SectorHint[] = [];
  const INDIA = "IN";
  for (const rule of lib.sectorRules.values()) {
    if (!ruleActive(rule, ov, e.licences, e)) continue;
    if (!rule.last_verified && !e.includeUnverified) { hiddenUnverified.push(rule.id); continue; }
    const all = rule.tested_at === "entity" ? [ENTITY]
      : rule.tested_at === "activity" ? reg.activities.map((a) => a.id) : reg.systems.map((s) => s.id);
    const app: SectorApplicability = { subjects: [], notApplicable: [] };
    sectorApplicability.set(rule.id, app);
    // Rules for a business activity reach only activities tagged with it, and the systems those activities use.
    // Only once tagging has started (B19 answered), so older engagements behave as before.
    const tags = rule.business_activities?.length && e.businessActivities ? rule.business_activities : undefined;
    const tagged = tags ? new Set(reg.activities.filter((a) => a.businessActivities?.some((t) => tags.includes(t))).map((a) => a.id)) : undefined;
    const taggedSystems = tagged ? new Set(reg.flows.filter((f) => tagged.has(f.activityId)).flatMap((f) => f.systems)) : undefined;
    const tagNote = tags ? tags.map(businessLabel).join(" or ").toLowerCase() : "";
    for (const subject of all) {
      if (tagged && rule.tested_at === "activity" && !tagged.has(subject)) {
        app.notApplicable.push({ subject, reason: `Not tagged as ${tagNote} (set on the activity in the register)`, auto: true }); continue;
      }
      if (taggedSystems && rule.tested_at === "system" && !taggedSystems.has(subject)) {
        app.notApplicable.push({ subject, reason: `Not used by an activity tagged as ${tagNote}`, auto: true }); continue;
      }
      const key = `${rule.id}|${subject}`;
      const r = e.obligationResults.find((x) => x.obligationId === rule.id && x.activityId === subject);
      if (r?.status === "not_applicable") { app.notApplicable.push({ subject, reason: r.naReason ?? "" }); continue; }
      app.subjects.push(subject);

      // Hints: facts already in the register that bear on this rule.
      if (rule.tested_at === "system" && rule.storage_scope !== "none") {
        const sys = reg.systems.find((s) => s.id === subject)!;
        const parts: [string, string | undefined][] = [["primary", sys.hostingRegion]];
        if (rule.storage_scope === "backups" || rule.storage_scope === "mirrors") parts.push(["backups", sys.backupRegion]);
        if (rule.storage_scope === "mirrors") parts.push(["replicas", sys.replicaRegions?.length ? sys.replicaRegions.join(", ") : undefined]);
        const outside = parts.filter(([, v]) => v && v.split(", ").some((c) => c !== INDIA));
        const unknown = parts.filter(([, v]) => !v);
        if (outside.length || unknown.length)
          hints.push({ key, kind: "region", text: parts.map(([k, v]) => `${k}: ${v ?? "not recorded"}`).join("; ") + (outside.length ? ". Some copies are outside India." : ". Record the missing region(s).") });
      }
      if (rule.tested_at === "activity" && rule.dpdpa_ground?.trim().toLowerCase().startsWith("consent")) {
        const act = reg.activities.find((a) => a.id === subject)!;
        if (act.lawfulBasis !== "consent")
          hints.push({ key, kind: "consent", text: `The rule's collection ground is "${rule.dpdpa_ground}", but ${subject} is recorded on ${basisLabel(act.lawfulBasis)}.` });
      }

      if (rule.tested_at === "activity" && rule.retention) {
        const text = retentionHint(rule, reg.activities.find((a) => a.id === subject)!);
        if (text) hints.push({ key, kind: "retention", text });
      }
      // A company-wide retention rule is compared with every activity; only real conflicts are listed,
      // since missing retention is already a red flag on the register.
      if (rule.tested_at === "entity" && rule.retention && rule.retention.kind !== "policy") {
        const rr = rule.retention;
        if (rr.kind === "none") hints.push({ key, kind: "retention", text: `${rule.id} says this data must not be stored at all. Confirm no activity keeps it.` });
        else if (!rr.period) hints.push({ key, kind: "retention", text: `${rule.id}'s period ("${rr.text}") is not a fixed length: compare it by hand with each activity's retention.` });
        else for (const act of reg.activities) {
          const text = retentionHint(rule, act);
          if (text && !/no retention recorded|clock starts/.test(text)) hints.push({ key, kind: "retention", text });
        }
      }

      if (!r) { notAssessed.push({ key, reason: "Sector rule applies but has no recorded result" }); continue; }
      const eff = effectiveObligationStatus(r, e.evidence);
      if (eff.downgraded) adjustments.push(`${key}: ${r.status} downgraded to not_met (no tier 1-3 evidence, G.1)`);
      const status = eff.status as ObligationStatus;
      sectorStatus.set(key, status);
      if (status === "met") continue;

      const ob = lib.obligations.get(rule.dpdpa_obligation);
      // Link only to obligation-subject pairs where the obligation actually applies.
      const obApplies = (a: string) => !!ob && (applicability.get(ob.id)?.subjects ?? []).includes(a);
      const linked = !ob ? [] : ob.scope === "entity" ? [`${ob.id}|${ENTITY}`]
        : rule.tested_at === "activity" ? (obApplies(subject) ? [`${ob.id}|${subject}`] : [])
        : rule.tested_at === "system"
          ? [...new Set(reg.flows.filter((f) => f.systems.includes(subject) && f.activityId !== UNASSIGNED && obApplies(f.activityId)).map((f) => `${ob.id}|${f.activityId}`))]
          : (applicability.get(ob.id)?.subjects ?? []).map((a) => `${ob.id}|${a}`);
      const scope = subject === ENTITY ? registerScope(reg, ov)
        : rule.tested_at === "activity" ? activityScope(reg, subject, ov) : systemScope(reg, subject, ov);
      const L = likelihood(status, []);
      const I = impact(scope, flagsFor(key), subject === ENTITY);
      const score = L.value * I.value;
      const advisory = rule.status !== "in_force";
      gaps.push({
        key, kind: "sector", scope: rule.tested_at, requirementId: rule.id, subjectId: subject,
        finding: `${rule.regulator}: ${firstSentence(rule.requirement)}. ${status.replace("_", " ")} ${subject === ENTITY ? "for the organisation" : `for ${subject}`}`,
        likelihood: L.value, impact: I.value, score, ...band(score),
        reasons: [...L.reasons, ...I.reasons, ...(advisory ? [`Rule is ${rule.status.replace("_", " ")}: advisory, not counted in risk totals`] : [])],
        escalators: flagsFor(key), linked, provisional: false, openQuestions: [], advisory, regulator: rule.regulator,
      });
    }
  }

  // ---- 6. Attach open questions to the gaps whose scoring rests on them ----
  const open = (e.openQuestions ?? []).filter((q) => q.status === "open");
  for (const g of gaps) {
    const touch = new Set([g.key, g.requirementId, g.subjectId, ...g.linked]);
    g.openQuestions = open.filter((q) => q.links.some((l) => touch.has(l))).map((q) => q.id);
  }

  gaps.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const tested = obligationStatus.size + sectorStatus.size + readings.size;
  return {
    gaps, openObligations, notAssessed, adjustments, obligationStatus, applicability, sectorApplicability, sectorStatus, hints, hiddenUnverified,
    coverage: { tested, total: tested + notAssessed.length },
  };
}

export function suggestOverlays(e: Engagement, lib: Library): string[] {
  const scope = { ...e.register, overlays: e.activeOverlays };
  return [...lib.overlays.values()].filter((o) => evaluate(o.suggest_when, scope)).map((o) => o.id);
}
