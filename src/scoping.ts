// Part B: scoping questionnaire -> active overlays, flags, follow-ups and silo seed.
import { LICENCE_CODES } from "./licences.js";
import { BUSINESS_CODES } from "./business.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { suggestOverlays } from "./gaps.js";
import type { Library } from "./library.js";
import type { Engagement } from "./types.js";

export type QType = "single" | "multi" | "text";
export interface Question { id: string; text: string; type: QType; options?: string[]; required: boolean }

export type AnswerCond =
  | { q: string; in: string[] }
  | { q: string; includes_any: string[] }
  | { any_of: AnswerCond[] };

export interface Questionnaire {
  questions: Question[];
  overlay_rules: { overlay: string; activates: AnswerCond; flags?: AnswerCond }[];
  follow_ups: { when: AnswerCond; note: string }[];
}

export type Answers = Record<string, string | string[]>;

export interface ScopingResult {
  activeOverlays: string[];
  licences: string[];                           // B17 answers that are licence codes
  businessActivities?: string[];                // B19 answers (v1.4.0+); undefined where the questionnaire has no B19
  reasons: Record<string, string[]>;           // overlay -> answers that switched it on
  flagged: { overlay: string; reason: string }[]; // confirm in discovery
  followUps: string[];
  siloSeed: string[];
}

export function loadQuestionnaire(root: string, version: string, lib: Library): Questionnaire {
  const q = parse(readFileSync(join(root, `v${version}`, "scoping.yaml"), "utf8")) as Questionnaire;
  const errs: string[] = [];
  const byId = new Map(q.questions.map((x) => [x.id, x]));
  if (byId.size !== q.questions.length) errs.push("Duplicate question IDs");

  const checkCond = (c: AnswerCond, where: string) => {
    if ("any_of" in c) return c.any_of.forEach((s, i) => checkCond(s, `${where}.any_of[${i}]`));
    const question = byId.get(c.q);
    if (!question) return errs.push(`${where}: unknown question ${c.q}`);
    const vals = "in" in c ? c.in : c.includes_any;
    if ("includes_any" in c && question.type !== "multi") errs.push(`${where}: includes_any on non-multi ${c.q}`);
    for (const v of vals) if (!question.options?.includes(v)) errs.push(`${where}: ${c.q} has no option "${v}"`);
  };
  for (const r of q.overlay_rules) {
    if (!lib.overlays.has(r.overlay)) errs.push(`overlay_rules: unknown overlay ${r.overlay}`);
    checkCond(r.activates, `${r.overlay}.activates`);
    if (r.flags) checkCond(r.flags, `${r.overlay}.flags`);
  }
  q.follow_ups.forEach((f, i) => checkCond(f.when, `follow_ups[${i}]`));
  for (const ov of lib.overlays.keys())
    if (!q.overlay_rules.some((r) => r.overlay === ov)) errs.push(`No scoping rule for overlay ${ov}`);
  if (errs.length) throw new Error(`Scoping questionnaire v${version} invalid:\n  ${errs.join("\n  ")}`);
  return q;
}

export function validateAnswers(q: Questionnaire, a: Answers): string[] {
  const errs: string[] = [];
  for (const question of q.questions) {
    const v = a[question.id];
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) {
      if (question.required) errs.push(`${question.id}: required`);
      continue;
    }
    if (question.type === "multi") {
      if (!Array.isArray(v)) { errs.push(`${question.id}: expects a list`); continue; }
      v.forEach((x) => { if (!question.options!.includes(x)) errs.push(`${question.id}: invalid option "${x}"`); });
    } else if (question.type === "single") {
      if (typeof v !== "string" || !question.options!.includes(v)) errs.push(`${question.id}: invalid option "${v}"`);
    } else if (typeof v !== "string") errs.push(`${question.id}: expects text`);
  }
  for (const k of Object.keys(a)) if (!q.questions.some((x) => x.id === k)) errs.push(`${k}: not a question`);
  return errs;
}

// Returns the answers that made the condition true (empty array = false).
function holds(c: AnswerCond, a: Answers): string[] {
  if ("any_of" in c) return c.any_of.flatMap((s) => holds(s, a));
  const v = a[c.q];
  if ("in" in c) return typeof v === "string" && c.in.includes(v) ? [`${c.q} = ${v}`] : [];
  const hits = Array.isArray(v) ? v.filter((x) => c.includes_any.includes(x)) : [];
  return hits.length ? [`${c.q} includes ${hits.join(", ")}`] : [];
}

export function runScoping(q: Questionnaire, a: Answers): ScopingResult {
  const errs = validateAnswers(q, a);
  if (errs.length) throw new Error(`Scoping answers incomplete or invalid:\n  ${errs.join("\n  ")}`);
  const activeOverlays: string[] = [];
  const reasons: Record<string, string[]> = {};
  const flagged: ScopingResult["flagged"] = [];
  for (const r of q.overlay_rules) {
    const why = holds(r.activates, a);
    if (why.length) { activeOverlays.push(r.overlay); reasons[r.overlay] = why; continue; }
    const flag = r.flags ? holds(r.flags, a) : [];
    if (flag.length) flagged.push({ overlay: r.overlay, reason: `${flag.join("; ")}: confirm in discovery` });
  }
  return {
    activeOverlays,
    licences: (Array.isArray(a.B17) ? a.B17 : []).filter((x) => LICENCE_CODES.has(x)),
    businessActivities: q.questions.some((x) => x.id === "B19") ? (Array.isArray(a.B19) ? a.B19 : []).filter((x) => BUSINESS_CODES.has(x)) : undefined,
    reasons,
    flagged,
    followUps: q.follow_ups.filter((f) => holds(f.when, a).length).map((f) => f.note),
    siloSeed: (a.B15 as string[]).filter((s) => s !== "other"),
  };
}

// After discovery: compare what scoping declared against what the register shows.
export interface ScopingDiscrepancy { overlay: string; kind: "found_not_declared" | "declared_not_found"; note: string }

const REGISTER_CHECKABLE = new Set(["children", "health", "financial", "employee", "marketing", "b2b", "cross_border", "cctv"]);

export function reconcileScoping(e: Engagement, lib: Library): ScopingDiscrepancy[] {
  const found = new Set(suggestOverlays(e, lib));
  const out: ScopingDiscrepancy[] = [];
  for (const ov of found)
    if (!e.activeOverlays.includes(ov) && REGISTER_CHECKABLE.has(ov))
      out.push({ overlay: ov, kind: "found_not_declared", note: `Register facts trigger ${ov}, but scoping did not activate it. Activate the overlay or record why not.` });
  for (const ov of e.activeOverlays)
    if (REGISTER_CHECKABLE.has(ov) && !found.has(ov))
      out.push({ overlay: ov, kind: "declared_not_found", note: `Scoping activated ${ov}, but no flow in the register shows it yet. Check discovery is complete before dropping it.` });
  return out;
}
