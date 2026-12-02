// Facts about an activity that come from its flows, so they are recorded once.
import type { DataCategory, Flow, Register } from "./types.js";

export interface ActivityFacts { flows: Flow[]; dataCategories: DataCategory[]; silos: string[]; systems: string[] }

export function activityFacts(reg: Register, activityId: string): ActivityFacts {
  const flows = reg.flows.filter((f) => f.activityId === activityId);
  const uniq = <T,>(xs: T[]) => [...new Set(xs)];
  return {
    flows,
    dataCategories: uniq(flows.flatMap((f) => f.dataCategories)),
    silos: uniq(flows.map((f) => f.silo)),
    systems: uniq(flows.flatMap((f) => f.systems)),
  };
}
