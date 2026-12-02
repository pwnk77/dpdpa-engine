import type { Counterparty, Flow, ProcessingActivity, Register, System, VolumeBand } from "./types.js";

// A Scope is the slice of the register a condition is judged against:
// one activity and its flows (obligations), one system and its flows (controls),
// or the whole register (overlay suggestions).
export interface Scope {
  activities: ProcessingActivity[];
  flows: Flow[];
  systems: System[];
  counterparties: Counterparty[];
  overlays: string[];
}

export type Condition = {
  always?: true;
  never?: true;
  lawful_basis_in?: ("consent" | "s7")[];
  flow_type_in?: string[];
  children?: true;
  counterparty_role_in?: string[];
  overlay_active?: string;
  cross_border?: true;
  has_vendor?: true;
  data_category_in?: string[];
  principal_category_in?: string[];
  volume_at_least?: VolumeBand;
  any_of?: Condition[];
};

export const CONDITION_KEYS = new Set([
  "always", "never", "lawful_basis_in", "flow_type_in", "children", "counterparty_role_in",
  "overlay_active", "cross_border", "has_vendor", "data_category_in", "principal_category_in",
  "volume_at_least", "any_of",
]);

const VOLUME_ORDER: VolumeBand[] = ["<1k", "1k-100k", "100k-1M", ">1M"];
const INDIA = "IN";

function counterpartiesOf(scope: Scope): Counterparty[] {
  const ids = new Set(scope.flows.map((f) => f.counterpartyId).filter(Boolean));
  return scope.counterparties.filter((c) => ids.has(c.id));
}

// All keys in one condition must hold (AND). any_of gives OR.
export function evaluate(cond: Condition, scope: Scope): boolean {
  for (const [key, value] of Object.entries(cond)) {
    if (!CONDITION_KEYS.has(key)) throw new Error(`Unknown condition key: ${key}`);
    if (!check(key, value, scope)) return false;
  }
  return true;
}

function check(key: string, value: any, s: Scope): boolean {
  switch (key) {
    case "always": return true;
    case "never": return false;
    case "lawful_basis_in":
      return s.activities.some((a) =>
        (value as string[]).some((v) => (v === "s7" ? a.lawfulBasis.startsWith("s7") : a.lawfulBasis === v)));
    case "flow_type_in":
      return s.flows.some((f) => (value as string[]).includes(f.type));
    case "children":
      // "unknown" counts: Part H says the module applies where the client cannot rule it out.
      return s.flows.some((f) => f.children !== "no") ||
        s.activities.some((a) => a.dataPrincipalCategories.includes("children"));
    case "counterparty_role_in":
      return counterpartiesOf(s).some((c) => (value as string[]).includes(c.role));
    case "overlay_active":
      return s.overlays.includes(value);
    case "cross_border":
      return s.flows.some((f) => f.type === "3d") ||
        counterpartiesOf(s).some((c) => c.country !== undefined && c.country !== INDIA) ||
        s.systems.some((sys) => sys.hostingRegion !== undefined && sys.hostingRegion !== INDIA);
    case "has_vendor":
      return s.systems.some((sys) => !!sys.vendorCounterpartyId) || s.flows.some((f) => f.type === "3a");
    case "data_category_in": {
      const cats = new Set<string>([
        ...s.flows.flatMap((f) => f.dataCategories),
        ...s.systems.flatMap((sys) => sys.dataClassification ?? []),
      ]);
      return (value as string[]).some((v) => cats.has(v));
    }
    case "principal_category_in":
      return s.activities.some((a) => a.dataPrincipalCategories.some((p) => (value as string[]).includes(p)));
    case "volume_at_least": {
      const min = VOLUME_ORDER.indexOf(value);
      return s.flows.some((f) => VOLUME_ORDER.indexOf(f.volume) >= min);
    }
    case "any_of":
      return (value as Condition[]).some((c) => evaluate(c, s));
  }
  return false;
}

// ---- Scope builders ----

export function activityScope(reg: Register, activityId: string, overlays: string[]): Scope {
  const flows = reg.flows.filter((f) => f.activityId === activityId);
  const sysIds = new Set(flows.flatMap((f) => f.systems));
  return {
    activities: reg.activities.filter((a) => a.id === activityId),
    flows,
    systems: reg.systems.filter((s) => sysIds.has(s.id)),
    counterparties: reg.counterparties,
    overlays,
  };
}

export function systemScope(reg: Register, systemId: string, overlays: string[]): Scope {
  const flows = reg.flows.filter((f) => f.systems.includes(systemId));
  const actIds = new Set(flows.map((f) => f.activityId));
  return {
    activities: reg.activities.filter((a) => actIds.has(a.id)),
    flows,
    systems: reg.systems.filter((s) => s.id === systemId),
    counterparties: reg.counterparties,
    overlays,
  };
}

export function registerScope(reg: Register, overlays: string[]): Scope {
  return { ...reg, overlays };
}
