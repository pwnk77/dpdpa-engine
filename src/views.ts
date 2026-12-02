// Read models for the company-wide and silo views of obligations.
import type { Condition } from "./conditions.js";
import { ruleActive, type Assessment, type Gap } from "./gaps.js";
import type { Library, Obligation, SectorRule } from "./library.js";
import { ENTITY, UNASSIGNED, type Engagement, type ObligationStatus } from "./types.js";

// Plain-language reason an obligation does not apply, from its condition.
export function notApplicableReason(c: Condition, overlayNames: Record<string, string> = {}): string {
  const parts: string[] = [];
  if (c.never) parts.push("Never switched on automatically");
  if (c.lawful_basis_in?.includes("consent")) parts.push("No processing activity relies on consent");
  if (c.lawful_basis_in?.includes("s7")) parts.push("No processing activity relies on a s. 7 legitimate use");
  if (c.flow_type_in) {
    const t = c.flow_type_in.join("/");
    parts.push(t === "1a/1b" ? "No flows collect personal data from outside the organisation"
      : t === "3a" ? "No flows go to a processor" : `No flows of type ${t}`);
  }
  if (c.children) parts.push("No flow holds, or may hold, children's data");
  if (c.counterparty_role_in) parts.push(`No ${c.counterparty_role_in.join(" or ").replace("_", " ")} among the counterparties on any flow`);
  if (c.overlay_active) parts.push(`The ${overlayNames[c.overlay_active] ?? c.overlay_active} overlay is not active`);
  if (c.cross_border) parts.push("No cross-border flows, foreign counterparties or foreign hosting");
  if (c.has_vendor) parts.push("No vendor-run systems or processor flows");
  if (c.data_category_in) parts.push(`No ${c.data_category_in.join(", ")} data`);
  if (c.principal_category_in) parts.push(`No ${c.principal_category_in.join(", ")} among data principals`);
  if (c.volume_at_least) parts.push(`No flow at ${c.volume_at_least} or above`);
  if (c.any_of) parts.push(c.any_of.map((x) => notApplicableReason(x, overlayNames)).join("; and "));
  return parts.join("; ") || "Conditions not met";
}

export type RollupState = "met" | "gap" | "partly_tested" | "untested" | "not_applicable";

export interface CompanyObligationRow {
  ob: Obligation;
  applies: boolean;
  reason?: string;                         // why not, when it does not apply
  subjects: string[];                      // ENTITY or activity IDs
  counts: Record<ObligationStatus | "untested", number>;
  state: RollupState;
  summary: string;
  gaps: Gap[];
  sectorRules: SectorRule[];               // live sector rules that overlap this obligation
}

export function companyObligations(e: Engagement, lib: Library, a: Assessment): CompanyObligationRow[] {
  const overlayNames = Object.fromEntries([...lib.overlays.values()].map((o) => [o.id, o.name]));
  return [...lib.obligations.values()].map((ob) => {
    const app = a.applicability.get(ob.id)!;
    const counts = { met: 0, partial: 0, not_met: 0, unknown: 0, untested: 0 };
    for (const s of app.subjects) {
      const st = a.obligationStatus.get(`${ob.id}|${s}`);
      counts[st ?? "untested"]++;
    }
    const gaps = a.gaps.filter((g) => g.requirementId === ob.id);
    const sectorRules = [...lib.sectorRules.values()].filter((r) => r.dpdpa_obligation === ob.id && ruleActive(r, e.activeOverlays, e.licences, e));
    let state: RollupState;
    let summary: string;
    if (!app.applies) { state = "not_applicable"; summary = "Does not apply"; }
    else if (counts.untested === app.subjects.length) { state = "untested"; summary = "Not yet tested"; }
    else if (counts.partial + counts.not_met + counts.unknown > 0) {
      state = "gap";
      summary = ob.scope === "entity"
        ? labelStatus(a.obligationStatus.get(`${ob.id}|${ENTITY}`)!)
        : `Gap in ${counts.partial + counts.not_met + counts.unknown} of ${app.subjects.length} ${app.subjects.length === 1 ? "activity" : "activities"}`;
    } else if (counts.untested > 0) { state = "partly_tested"; summary = `Met for ${counts.met}; ${counts.untested} untested`; }
    else { state = "met"; summary = ob.scope === "entity" ? "Met" : counts.met === 1 ? "Met for its 1 activity" : `Met for all ${counts.met} activities`; }
    const held = a.openObligations.some((o) => o.key.startsWith(`${ob.id}|`));
    if (held && state === "met") summary += " (held open by a control below target)";
    return { ob, applies: app.applies, reason: app.applies ? undefined : notApplicableReason(ob.applies_when, overlayNames), subjects: app.subjects, counts, state, summary, gaps, sectorRules };
  });
}

const labelStatus = (s: ObligationStatus) => ({ met: "Met", partial: "Partially met", not_met: "Not met", unknown: "Unknown" })[s];

// ---- Silo view ----

export interface SiloView {
  silo: string;
  activities: string[];
  flows: string[];
  touchpoints: boolean;                    // has type 6 flows: receives rights requests or grievances
  obligations: { ob: Obligation; activityId: string; status: ObligationStatus | "untested" }[];
  gaps: Gap[];
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

export function siloViews(e: Engagement, lib: Library, a: Assessment, seed: string[] = []): SiloView[] {
  const reg = e.register;
  const names = new Map<string, string>();      // normalised -> display
  for (const s of [...seed, ...reg.flows.map((f) => f.silo)])
    if (!names.has(norm(s))) names.set(norm(s), s.replace(/_/g, " "));

  return [...names.entries()].map(([key, display]) => {
    const flows = reg.flows.filter((f) => norm(f.silo) === key);
    const actIds = [...new Set(flows.map((f) => f.activityId).filter((a) => a !== UNASSIGNED))];
    const obligations = [...lib.obligations.values()]
      .filter((ob) => ob.scope === "activity")
      .flatMap((ob) => (a.applicability.get(ob.id)?.subjects ?? [])
        .filter((s) => actIds.includes(s))
        .map((s) => ({ ob, activityId: s, status: a.obligationStatus.get(`${ob.id}|${s}`) ?? ("untested" as const) })));
    const sysIds = new Set(flows.flatMap((f) => f.systems));
    const gaps = a.gaps.filter((g) =>
      (g.kind !== "control" && actIds.includes(g.subjectId)) || (g.kind !== "obligation" && sysIds.has(g.subjectId)));
    return { silo: display, activities: actIds, flows: flows.map((f) => f.id), touchpoints: flows.some((f) => f.type === "6"), obligations, gaps };
  });
}

// ---- Sector rules overview ----

export type Freshness = "verified" | "stale" | "unverified";
export const STALE_AFTER_DAYS = 180;

export function freshness(rule: SectorRule, today: string): Freshness {
  if (!rule.last_verified) return "unverified";
  const days = (Date.parse(today) - Date.parse(rule.last_verified)) / 86_400_000;
  return days > STALE_AFTER_DAYS ? "stale" : "verified";
}

export interface SectorRow {
  rule: SectorRule;
  subjects: string[];
  notApplicable: { subject: string; reason: string; auto?: boolean }[];
  counts: Record<ObligationStatus | "untested", number>;
  state: RollupState;
  summary: string;
  gaps: Gap[];
  freshness: Freshness;
  hints: number;
}

export function sectorOverview(e: Engagement, lib: Library, a: Assessment, today: string): SectorRow[] {
  return [...a.sectorApplicability.entries()].map(([id, app]) => {
    const rule = lib.sectorRules.get(id)!;
    const counts = { met: 0, partial: 0, not_met: 0, unknown: 0, untested: 0 };
    for (const s of app.subjects) counts[a.sectorStatus.get(`${id}|${s}`) ?? "untested"]++;
    const open = counts.partial + counts.not_met + counts.unknown;
    const where = rule.tested_at === "entity" ? "" : rule.tested_at === "activity" ? " activities" : " systems";
    let state: RollupState, summary: string;
    if (app.subjects.length === 0) { state = "not_applicable"; summary = "Ruled out everywhere it could apply"; }
    else if (counts.untested === app.subjects.length) { state = "untested"; summary = "Not yet tested"; }
    else if (open) { state = "gap"; summary = rule.tested_at === "entity" ? "Gap" : `Gap in ${open} of ${app.subjects.length}${where}`; }
    else if (counts.untested) { state = "partly_tested"; summary = `Met for ${counts.met}; ${counts.untested} untested`; }
    else { state = "met"; summary = rule.tested_at === "entity" ? "Met" : `Met for all ${counts.met}${where}`; }
    return {
      rule, subjects: app.subjects, notApplicable: app.notApplicable, counts, state, summary,
      gaps: a.gaps.filter((g) => g.requirementId === id), freshness: freshness(rule, today),
      hints: a.hints.filter((h) => h.key.startsWith(`${id}|`)).length,
    };
  });
}
