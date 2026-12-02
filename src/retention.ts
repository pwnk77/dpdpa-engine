// Retention recorded on processing activities, and how it compares with sector rules (OB-08, s. 8(7)).
import type { SectorRule } from "./library.js";
import type { ActivityRetention, DeletionMethod, Flow, ProcessingActivity } from "./types.js";

export const DELETION_LABEL: Record<DeletionMethod, string> = {
  hard_delete: "Deleted", anonymise: "Anonymised", archive: "Archived with restricted access",
  physical_destruction: "Media physically destroyed", none: "Not deleted",
};

const DAYS = { hours: 1 / 24, days: 1, months: 30.44, years: 365.25 } as const;
export const toDays = (p: { amount: number; unit: keyof typeof DAYS }) => p.amount * DAYS[p.unit];
const fmt = (p: { amount: number; unit: string }) => `${p.amount} ${p.amount === 1 ? p.unit.replace(/s$/, "") : p.unit}`;

// Recorded means a period, or an explicit "while the purpose lasts" with what ends it.
export function retentionRecorded(r?: ActivityRetention): boolean {
  return !!r && (!!r.period || (!!r.untilPurposeEnds && !!r.trigger));
}

export function describeRetention(r?: ActivityRetention): string {
  if (!r || (!r.period && !r.untilPurposeEnds)) return "Not recorded";
  const how = r.period ? `Kept ${fmt(r.period)}` : "Kept while the purpose lasts";
  const from = r.trigger ? (r.period ? ` from ${r.trigger}` : `, until ${r.trigger}`) : "";
  const hold = r.legalHold ? `; longer where ${r.legalHold.law} requires${r.legalHold.period ? ` (${fmt(r.legalHold.period)})` : ""}` : "";
  const del = r.deletionMethod ? `; then ${DELETION_LABEL[r.deletionMethod].toLowerCase()}` : "; deletion method not recorded";
  return how + from + hold + del;
}

// The longest the activity may keep data under its own record: its period, or a legal hold if longer.
function longest(r: ActivityRetention): number | undefined {
  const a = r.period ? toDays(r.period) : undefined;
  const h = r.legalHold?.period ? toDays(r.legalHold.period) : undefined;
  return a === undefined ? h : h === undefined ? a : Math.max(a, h);
}

// A hint comparing one sector rule's retention with one activity. Hints inform the result; they never decide it.
export function retentionHint(rule: SectorRule, act: ProcessingActivity): string | undefined {
  const rr = rule.retention;
  if (!rr || rr.kind === "policy") return undefined;
  const r = act.retention;
  const want = rr.period ? `${fmt(rr.period)}${rr.rolling ? " (rolling)" : ""}${rr.trigger ? ` from ${rr.trigger}` : ""}` : rr.text;
  if (rr.kind === "none")
    return `${rule.id} says this data must not be stored at all${rr.trigger ? ` (${rr.trigger})` : ""}. Confirm ${act.id} does not keep it.`;
  if (!retentionRecorded(r)) return `${rule.id} sets ${rr.kind === "min" ? "a minimum" : "a maximum"} of ${want}, but ${act.id} has no retention recorded.`;
  if (!rr.period) return `${rule.id}: ${rr.kind === "min" ? "keep at least" : "delete within"} "${rr.text}". Not a fixed period, so compare by hand with ${act.id}: ${describeRetention(r)}.`;
  const need = toDays(rr.period);
  const has = longest(r!);
  if (rr.kind === "min") {
    if (has === undefined) return `${rule.id} requires keeping at least ${want}. ${act.id} keeps data while the purpose lasts; record that law as a reason to keep it longer.`;
    if (has + 1 < need) return `${rule.id} requires keeping at least ${want}, but ${act.id} keeps it ${r!.period ? fmt(r!.period) : "for less"}${r!.legalHold?.period ? ` (legal hold ${fmt(r!.legalHold.period)})` : ""}. Check whether the rule covers this activity's data.`;
    if (rr.trigger && r!.trigger && rr.trigger.toLowerCase() !== r!.trigger.toLowerCase())
      return `${rule.id}'s clock starts at "${rr.trigger}"; ${act.id}'s starts at "${r!.trigger}". Check they line up.`;
    return undefined;
  }
  // max
  if (r!.untilPurposeEnds && !r!.period) return `${rule.id} allows at most ${want}, but ${act.id} has no fixed period. Check it can't run longer.`;
  if (r!.period && toDays(r!.period) > need + 1) return `${rule.id} allows at most ${want}, but ${act.id} keeps data ${fmt(r!.period)}.`;
  return undefined;
}

// v0.12 moved retention from flows to activities. Carries flow text into the activity's note, once.
export function migrateFlowRetention(activities: ProcessingActivity[], flows: Flow[]): boolean {
  let changed = false;
  for (const f of flows) {
    if (!f.retention && !f.deletionMethod) continue;
    const line = `${f.id}${f.name ? ` (${f.name})` : ""}: ${f.retention ?? "no period"}${f.deletionMethod ? `; deletion: ${f.deletionMethod.replace("_", " ")}` : ""}`;
    const act = activities.find((a) => a.id === f.activityId);
    if (act) {
      act.retention ??= {};
      act.retention.note = act.retention.note ? `${act.retention.note}\n${line}` : `Carried over from flows: ${line}`;
      const methods = new Set(flows.filter((x) => x.activityId === act.id && x.deletionMethod).map((x) => x.deletionMethod));
      if (!act.retention.deletionMethod && methods.size === 1) act.retention.deletionMethod = [...methods][0];
    } else f.retentionException = f.retentionException ?? `Recorded before v0.12: ${line}`;
    delete f.retention; delete f.deletionMethod;
    changed = true;
  }
  return changed;
}

