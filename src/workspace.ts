// Assessment as a work queue: one workspace per subject (the company, each activity, each system),
// holding every test that applies to it, whatever library it comes from.
import { describeRetention, retentionHint } from "./retention.js";
import { evaluate, systemScope } from "./conditions.js";
import type { Assessment } from "./gaps.js";
import type { Library } from "./library.js";
import { effectiveControlScore } from "./rules.js";
import { targetFor } from "./scoring.js";
import { ENTITY, type Engagement, type Evidence } from "./types.js";

export type SubjectKind = "entity" | "activity" | "system";

export interface WorkItem {
  source: "dpdpa" | "sector" | "control";
  id: string;                    // OB-07, RBI011, DP-T01
  key: string;                   // id|subject
  title: string;
  reference: string;             // provision, instrument or what the control serves
  test?: string;
  evidenceStandard: string;
  note?: string;                 // unsettled interpretation or ambiguity
  regulator?: string;
  advisory?: boolean;            // draft or recommended sector rule
  technical: boolean;            // recorded by the technical reviewer
  allowsNotApplicable: boolean;  // sector rules tested per activity or system
  recorded: boolean;
  status?: string;               // as recorded: met, partial, not_met, unknown, not_applicable
  effectiveStatus?: string;      // after the evidence rule
  naReason?: string;
  score?: number;                // controls: effective score
  recordedScore?: number;
  finding?: string;              // the assessor's finding as recorded
  target?: number;
  evidence: Evidence[];
  gapKey?: string;
  band?: string;
  hints: string[];
}

export interface Subject { id: string; kind: SubjectKind; name: string; detail: string }

export function subjects(e: Engagement): Subject[] {
  const reg = e.register;
  return [
    { id: ENTITY, kind: "entity", name: "Company-wide", detail: "Breach response, rights, grievances, security policy, records and other duties run once for the organisation" },
    ...reg.activities.map((a) => ({ id: a.id, kind: "activity" as const, name: a.name, detail: `Processing activity · ${a.dataPrincipalCategories.join(", ") || "data principals not set"}` })),
    ...reg.systems.map((s) => ({ id: s.id, kind: "system" as const, name: s.name, detail: `System · ${s.hostingRegion ?? "region not recorded"}${s.vendorCounterpartyId ? ` · ${reg.counterparties.find((c) => c.id === s.vendorCounterpartyId)?.name ?? "vendor"}` : ""}` })),
  ];
}

const RETENTION_OB = "OB-08";
// What the register says about an activity's retention, shown beside OB-08.
function retentionFacts(e: Engagement, lib: Library, a: Assessment, subject: string): string[] {
  const act = e.register.activities.find((x) => x.id === subject);
  if (!act) return [];
  const out = [`Retention: ${describeRetention(act.retention)}`];
  // Sector rules with a retention period that apply here (not ruled out for this activity or the company).
  for (const [id, app] of a.sectorApplicability) {
    const rule = lib.sectorRules.get(id)!;
    if (!rule.retention || !(app.subjects.includes(subject) || app.subjects.includes(ENTITY))) continue;
    const h = retentionHint(rule, act);
    if (h) out.push(h);
  }
  if (act.retention?.note) out.push(`Retention note: ${act.retention.note}`);
  for (const f of e.register.flows.filter((x) => x.activityId === subject && x.retentionException))
    out.push(`Exception on ${f.id}${f.name ? ` (${f.name})` : ""}: ${f.retentionException}`);
  return out;
}

export function workItems(e: Engagement, lib: Library, a: Assessment, subject: string): WorkItem[] {
  const reg = e.register;
  const kind: SubjectKind = subject === ENTITY ? "entity" : reg.systems.some((s) => s.id === subject) ? "system" : "activity";
  const evOf = (ids: string[]) => e.evidence.filter((x) => ids.includes(x.id));
  const gapOf = (key: string) => a.gaps.find((g) => g.key === key);
  const items: WorkItem[] = [];

  // DPDPA obligations (company-wide or per activity)
  if (kind !== "system") {
    for (const ob of lib.obligations.values()) {
      if (!a.applicability.get(ob.id)?.subjects.includes(subject)) continue;
      const key = `${ob.id}|${subject}`;
      const r = e.obligationResults.find((x) => x.obligationId === ob.id && x.activityId === subject);
      const gap = gapOf(key);
      items.push({
        source: "dpdpa", id: ob.id, key, title: ob.name, reference: ob.provision,
        evidenceStandard: ob.evidence, note: ob.interpretation_note, technical: false, allowsNotApplicable: false,
        recorded: !!r, status: r?.status, effectiveStatus: a.obligationStatus.get(key), evidence: evOf(r?.evidenceIds ?? []), finding: r?.note,
        gapKey: gap?.key, band: gap?.band, hints: ob.id === RETENTION_OB && kind === "activity" ? retentionFacts(e, lib, a, subject) : [],
      });
    }
  }

  // Sector rules tested at this kind of subject, including any ruled out here (so they can be reconsidered)
  const level = kind === "entity" ? "entity" : kind;
  for (const [id, app] of a.sectorApplicability) {
    const rule = lib.sectorRules.get(id)!;
    if (rule.tested_at !== level) continue;
    const ruledOut = app.notApplicable.find((n) => n.subject === subject && !n.auto);
    if (!app.subjects.includes(subject) && !ruledOut) continue;
    const key = `${id}|${subject}`;
    const r = e.obligationResults.find((x) => x.obligationId === id && x.activityId === subject);
    const gap = gapOf(key);
    items.push({
      source: "sector", id, key, title: rule.requirement, reference: rule.instrument, test: rule.test,
      evidenceStandard: rule.evidence, note: rule.ambiguity, regulator: rule.regulator, advisory: rule.status !== "in_force",
      technical: rule.tested_at === "system", allowsNotApplicable: rule.tested_at !== "entity",
      recorded: !!r, status: r?.status, effectiveStatus: a.sectorStatus.get(key), naReason: r?.naReason, finding: r?.note,
      evidence: evOf(r?.evidenceIds ?? []), gapKey: gap?.key, band: gap?.band,
      hints: a.hints.filter((h) => h.key === key).map((h) => h.text),
    });
  }

  // Technical controls (systems)
  if (kind === "system") {
    const scope = systemScope(reg, subject, e.activeOverlays);
    for (const c of lib.controls.values()) {
      if (!evaluate(c.applies_when, scope)) continue;
      const key = `${c.id}|${subject}`;
      const r = e.controlResults.find((x) => x.controlId === c.id && x.systemId === subject);
      const eff = r ? effectiveControlScore(r, e.evidence) : undefined;
      const gap = gapOf(key);
      items.push({
        source: "control", id: c.id, key, title: c.name, reference: c.outcome, test: c.test,
        evidenceStandard: c.evidence, technical: true, allowsNotApplicable: false,
        recorded: !!r, score: eff?.score, recordedScore: r?.score, finding: r?.note, target: targetFor(lib, c.id, scope, e.activeOverlays),
        evidence: evOf(r?.evidenceIds ?? []), gapKey: gap?.key, band: gap?.band, hints: [],
      });
    }
  }
  return items;
}

export interface QueueRow extends Subject { total: number; recorded: number; gaps: number; technical: boolean }

export function workQueue(e: Engagement, lib: Library, a: Assessment): QueueRow[] {
  return subjects(e).map((s) => {
    const items = workItems(e, lib, a, s.id);
    return {
      ...s,
      total: items.length,
      recorded: items.filter((i) => i.recorded).length,
      gaps: items.filter((i) => i.gapKey && !i.advisory).length,
      technical: s.kind === "system",
    };
  });
}
