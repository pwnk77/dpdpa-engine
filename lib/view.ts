import "server-only";
import { activityScope, evaluate, registerScope, systemScope } from "../src/conditions.js";
import { ENTITY } from "../src/types.js";
import { companyObligations, sectorOverview, siloViews } from "../src/views.js";
import { subjects, workItems, workQueue } from "../src/workspace.js";
import { assess, suggestOverlays, type Assessment } from "../src/gaps.js";
import { assessmentGate, effectiveControlScore } from "../src/rules.js";
import { escalatorSuggestions, type Suggestion } from "../src/workshop.js";
import { reconcileScoping, validateAnswers } from "../src/scoping.js";
import { targetFor } from "../src/scoring.js";
import { getLibrary, getQuestionnaire, readStore, type Store } from "./store";

// Everything a page needs, computed fresh from the store on each request.
export async function loadView() {
  return viewFor(await readStore());
}

// The same view for any engagement's store (the home page summarises each one).
export function viewFor(store: Store) {
  const e = store.engagement;
  const lib = getLibrary(e.libraryVersion);
  let assessment: Assessment | undefined;
  let assessError: string | undefined;
  try { assessment = assess(e, lib); } catch (err) { assessError = (err as Error).message; }
  const scopingErrors = store.scopingAnswers ? validateAnswers(getQuestionnaire(e.libraryVersion), store.scopingAnswers) : ["not started"];
  const scopingComplete = scopingErrors.length === 0;
  return {
    store, e, lib, assessment, assessError, scopingComplete, scopingErrors,
    gate: assessmentGate(e.register),
    suggested: suggestOverlays(e, lib),
    discrepancies: scopingComplete ? reconcileScoping(e, lib) : [],
  };
}

export type Cell =
  | { kind: "na" }
  | { kind: "untested"; target: number }
  | { kind: "scored"; score: number; recorded: number; target: number; capped: boolean };

// The system x control grid.
export async function controlGrid() {
  const v = await loadView();
  const { e, lib } = v;
  const controls = [...lib.controls.values()];
  const rows = e.register.systems.map((sys) => {
    const scope = systemScope(e.register, sys.id, e.activeOverlays);
    const cells: Record<string, Cell> = {};
    for (const c of controls) {
      if (!evaluate(c.applies_when, scope)) { cells[c.id] = { kind: "na" }; continue; }
      const target = targetFor(lib, c.id, scope, e.activeOverlays);
      const r = e.controlResults.find((x) => x.controlId === c.id && x.systemId === sys.id);
      if (!r) { cells[c.id] = { kind: "untested", target }; continue; }
      const eff = effectiveControlScore(r, e.evidence);
      cells[c.id] = { kind: "scored", score: eff.score, recorded: r.score, target, capped: eff.capped };
    }
    return { sys, cells };
  });
  return { ...v, controls, rows };
}

// Obligations that apply: once for the organisation, then per activity.
export async function obligationMatrix() {
  const v = await loadView();
  const { e, lib } = v;
  const regScope = registerScope(e.register, e.activeOverlays);
  return {
    ...v,
    entity: [...lib.obligations.values()]
      .filter((o) => o.scope === "entity" && evaluate(o.applies_when, regScope))
      .map((o) => ({ o, result: e.obligationResults.find((r) => r.obligationId === o.id && r.activityId === ENTITY) })),
    rows: e.register.activities.map((act) => {
      const scope = activityScope(e.register, act.id, e.activeOverlays);
      return {
        act,
        obligations: [...lib.obligations.values()]
          .filter((o) => o.scope === "activity" && evaluate(o.applies_when, scope))
          .map((o) => ({ o, result: e.obligationResults.find((r) => r.obligationId === o.id && r.activityId === act.id) })),
      };
    }),
  };
}

export async function companyView() {
  const v = await loadView();
  return { ...v, rows: v.assessment ? companyObligations(v.e, v.lib, v.assessment) : [] };
}

export async function siloView() {
  const v = await loadView();
  const seed = (v.store.scopingAnswers?.B15 as string[] | undefined)?.filter((s) => s !== "other") ?? [];
  return { ...v, silos: v.assessment ? siloViews(v.e, v.lib, v.assessment, seed) : [] };
}

export async function sectorView() {
  const v = await loadView();
  const today = new Date().toISOString().slice(0, 10);
  return { ...v, today, rows: v.assessment ? sectorOverview(v.e, v.lib, v.assessment, today) : [] };
}

export async function queueView() {
  const v = await loadView();
  return { ...v, queue: v.assessment ? workQueue(v.e, v.lib, v.assessment) : [] };
}

export async function workspaceView(subject: string) {
  const v = await loadView();
  const all = subjects(v.e);
  const idx = all.findIndex((s) => s.id === subject);
  return {
    ...v,
    subject: idx >= 0 ? all[idx] : undefined,
    next: idx >= 0 ? all[idx + 1] : undefined,
    prev: idx > 0 ? all[idx - 1] : undefined,
    items: v.assessment && idx >= 0 ? workItems(v.e, v.lib, v.assessment, subject) : [],
  };
}

// The scoring workshop: each gap with what the decision rests on, its score before manual escalators, and prompts.
export async function workshopView() {
  const v = await loadView();
  const { e, lib, assessment: a } = v;
  if (!a) return { ...v, cards: [], suggestions: new Map<string, Suggestion[]>() };
  const base = new Map(assess({ ...e, escalators: [] }, lib).gaps.map((g) => [g.key, g]));
  const suggestions = escalatorSuggestions(e, a.gaps);
  const name = (id: string) => id === ENTITY ? "Company-wide"
    : e.register.activities.find((x) => x.id === id)?.name ?? e.register.systems.find((x) => x.id === id)?.name ?? id;
  const cards = a.gaps.filter((g) => !g.advisory).map((g) => {
    const r = g.kind === "control"
      ? e.controlResults.find((x) => `${x.controlId}|${x.systemId}` === g.key)
      : e.obligationResults.find((x) => `${x.obligationId}|${x.activityId}` === g.key);
    return {
      gap: g, subjectName: name(g.subjectId), base: base.get(g.key),
      finding: r?.note, evidence: e.evidence.filter((x) => r?.evidenceIds.includes(x.id)),
      manual: e.escalators.filter((x) => x.gapKey === g.key),
    };
  });
  return { ...v, cards, suggestions };
}
