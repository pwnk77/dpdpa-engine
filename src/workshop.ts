// The scoring workshop (Part I.2): escalators decided per gap, with reasons, then signed off by the partner.
import type { Gap } from "./gaps.js";
import type { Engagement, Escalator } from "./types.js";

export const ESCALATOR_INFO: Record<Escalator, { label: string; effect: string; when: string }> = {
  unauthorised_exposure: {
    label: "Data exposed to an unauthorised party",
    effect: "raises impact to 4",
    when: "Personal data was actually accessed, disclosed or left open to people who shouldn't have it, not just at risk of it.",
  },
  channel_wide_failure: {
    label: "Failure across a whole channel",
    effect: "raises impact to at least 3",
    when: "The same failure affects a whole channel or product (every user of the app, every SMS sent), not one case.",
  },
};

export interface Suggestion { escalator: Escalator; why: string }

const EXPOSURE = /\b(expos\w*|breach\w*|leak\w*|publicly|public bucket|accessed|unauthori[sz]ed|disclosed|readable)\b/i;

// Prompts for the reviewer, never automatic changes.
export function escalatorSuggestions(e: Engagement, gaps: Gap[]): Map<string, Suggestion[]> {
  const out = new Map<string, Suggestion[]>();
  const add = (key: string, s: Suggestion) => {
    if (e.escalators.some((x) => x.gapKey === key && x.escalator === s.escalator)) return;
    out.set(key, [...(out.get(key) ?? []), s]);
  };
  const resultText = (g: Gap): string => {
    const r = g.kind === "control"
      ? e.controlResults.find((x) => `${x.controlId}|${x.systemId}` === g.key)
      : e.obligationResults.find((x) => `${x.obligationId}|${x.activityId}` === g.key);
    if (!r) return "";
    const ev = e.evidence.filter((x) => r.evidenceIds.includes(x.id)).map((x) => `${x.location} ${x.shows} ${x.limitation ?? ""}`);
    return [r.note ?? "", ...ev].join(" ");
  };
  for (const g of gaps) {
    const m = resultText(g).match(EXPOSURE);
    if (m) add(g.key, { escalator: "unauthorised_exposure", why: `The finding or evidence mentions "${m[0]}".` });
  }
  const byReq = new Map<string, Gap[]>();
  for (const g of gaps) if (g.subjectId !== "ENTITY") byReq.set(g.requirementId, [...(byReq.get(g.requirementId) ?? []), g]);
  for (const [req, list] of byReq)
    if (list.length >= 2) for (const g of list)
      add(g.key, { escalator: "channel_wide_failure", why: `${req} has a gap on ${list.length} subjects (${list.map((x) => x.subjectId).join(", ")}).` });
  return out;
}
