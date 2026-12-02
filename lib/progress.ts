import "server-only";
import { CURRENT_LIBRARY } from "./store";
import type { viewFor } from "./view";
import { UNASSIGNED } from "../src/types";
import { workQueue } from "../src/workspace";

type View = ReturnType<typeof viewFor>;
export type StageState = "done" | "doing" | "todo";
export interface Stage { state: StageState; note: string }
export interface Step { text: string; href: string; who?: string }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Where the engagement stands, stage by stage, in plain words.
export function stages(v: View): Record<"setup" | "map" | "assess" | "results", Stage> {
  const { e, store, gate, assessment: a, scopingComplete, scopingErrors } = v;
  const reg = e.register;
  const answered = store.scopingAnswers ? Math.max(0, scopingErrors.length) : -1;
  const setup: Stage = scopingComplete
    ? { state: e.profile?.legalName ? "done" : "doing", note: e.profile?.legalName ? "Scoping done" : "Scoping done; profile incomplete" }
    : { state: answered < 0 ? "todo" : "doing", note: answered < 0 ? "Scoping not started" : `${plural(scopingErrors.length, "scoping question")} left` };
  const checked = reg.flows.filter((f) => f.validation !== "silo_reported").length;
  const map: Stage = reg.flows.length === 0 && reg.activities.length === 0
    ? { state: "todo", note: "Nothing mapped yet" }
    : gate.open ? { state: "done", note: `${plural(reg.flows.length, "flow")} checked` }
    : { state: "doing", note: `${checked} of ${plural(reg.flows.length, "flow")} checked` };
  const cov = a?.coverage ?? { tested: 0, total: 0 };
  const assess: Stage = cov.tested === 0 ? { state: "todo", note: gate.open ? "No results yet" : "After mapping" }
    : cov.tested < cov.total ? { state: "doing", note: `${cov.tested} of ${cov.total} tests recorded` }
    : { state: "done", note: `All ${cov.total} tests recorded` };
  const gaps = a?.gaps.filter((g) => !g.advisory) ?? [];
  const openQs = (e.openQuestions ?? []).filter((q) => q.status === "open").length;
  const results: Stage = cov.tested === 0 ? { state: "todo", note: "After testing" }
    : { state: assess.state === "done" && gaps.length === 0 && openQs === 0 ? "done" : "doing", note: `${plural(gaps.length, "gap")} · ${plural(openQs, "open question")}` };
  return { setup, map, assess, results };
}

// What to do next, most pressing first.
export function nextSteps(v: View): Step[] {
  const { e, gate, assessment: a, scopingComplete, scopingErrors, store } = v;
  const reg = e.register;
  const steps: Step[] = [];
  if (e.libraryVersion !== CURRENT_LIBRARY) steps.push({ text: `Move this engagement to library v${CURRENT_LIBRARY}`, href: "/engagements", who: "partner" });
  if (!scopingComplete) steps.push({ text: store.scopingAnswers ? `Finish scoping: ${plural(scopingErrors.length, "question")} still need an answer` : "Answer the scoping questions, so the right modules apply", href: "/scoping" });
  if (reg.activities.length === 0 && reg.flows.length === 0) steps.push({ text: "Map the first processing activity and its flows", href: "/register" });
  const unassigned = reg.flows.filter((f) => f.activityId === UNASSIGNED).length;
  if (unassigned) steps.push({ text: `Link ${plural(unassigned, "flow")} to a processing activity`, href: `/register#${UNASSIGNED}` });
  const unchecked = reg.flows.filter((f) => f.validation === "silo_reported").length;
  if (unchecked) steps.push({ text: `Check ${plural(unchecked, "flow")} against the client's own records`, href: "/register?view=flows" });
  const unclassified = reg.systems.filter((s) => !s.dataClassification?.length).length;
  if (unclassified) steps.push({ text: `Confirm what data ${plural(unclassified, "system")} hold`, href: "/register?view=systems", who: "technical reviewer" });
  const noBasis = reg.activities.filter((x) => x.lawfulBasis === "unknown").length;
  if (noBasis) steps.push({ text: `Decide the lawful basis for ${plural(noBasis, "activity", "activities")}`, href: "/register" });
  if (gate.open && a) {
    const queue = workQueue(e, v.lib, a).filter((r) => r.recorded < r.total);
    const legal = queue.filter((r) => !r.technical);
    const tech = queue.filter((r) => r.technical);
    const step = (list: typeof queue, who?: string) => {
      const r = list[0];
      const more = list.length - 1;
      steps.push({ text: `Assess ${r.name}: ${r.recorded} of ${r.total} tests recorded${more ? ` (then ${plural(more, "more subject")})` : ""}`, href: `/assess/${r.id}`, who });
    };
    if (legal.length) step(legal);
    if (tech.length) step(tech, "technical reviewer");
  }
  const realGaps = a?.gaps.filter((g) => !g.advisory).length ?? 0;
  if (realGaps && (!e.workshop || e.workshop.changedSince))
    steps.push({ text: e.workshop ? "Sign off the scoring workshop again: escalators changed since" : `Hold the scoring workshop on ${plural(realGaps, "gap")}`, href: "/workshop", who: "partner" });
  const critical = a?.gaps.filter((g) => g.band === "Critical" && !g.advisory).length ?? 0;
  if (critical) steps.push({ text: `Agree interim measures for ${plural(critical, "critical gap")}`, href: "/gaps?band=Critical", who: "partner" });
  const openQs = (e.openQuestions ?? []).filter((q) => q.status === "open").length;
  if (openQs) steps.push({ text: `Resolve ${plural(openQs, "open question")}`, href: "/questions" });
  if (!e.profile?.legalName || !e.profile?.dpoName) steps.push({ text: "Complete the client profile (legal name, DPO)", href: "/profile" });
  return steps;
}
