import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { activityScope, evaluate } from "../src/conditions.js";
import { assess } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { activityFacts } from "../src/register.js";
import { assessmentGate } from "../src/rules.js";
import { UNASSIGNED } from "../src/types.js";
import { siloViews } from "../src/views.js";
import { sampleEngagement, V } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), V);

describe("activities take their facts from their flows", () => {
  it("derives data categories, silos and systems", () => {
    const e = sampleEngagement();
    const f = activityFacts(e.register, "PA-002");
    expect(f.flows.map((x) => x.id)).toEqual(["MKT-1A-001", "MKT-3A-001"]);
    expect(f.dataCategories.sort()).toEqual(["behavioural", "contact"]);
    expect(f.silos).toEqual(["Marketing"]);
    expect(f.systems).toEqual(["SYS-002"]);
  });

  it("ignores categories typed on the activity itself", () => {
    const e = sampleEngagement();
    e.register.activities[0].dataCategories = ["health"]; // legacy field, not in any flow
    expect(evaluate({ data_category_in: ["health"] }, activityScope(e.register, "PA-001", []))).toBe(false);
  });

  it("builds silos from flows only", () => {
    const e = sampleEngagement();
    const names = siloViews(e, lib, assess(e, lib)).map((s) => s.silo);
    expect(names).toEqual(["Sales", "Marketing", "HR"]); // activity-level "Ops" and "Finance" no longer appear
  });
});

describe("unassigned flows", () => {
  it("are allowed while mapping but block the Phase 3 gate", () => {
    const e = sampleEngagement();
    e.register.flows.push({ ...e.register.flows[0], id: "SALES-1A-002", name: "Walk-in enquiries", activityId: UNASSIGNED });
    const g = assessmentGate(e.register);
    expect(g.open).toBe(false);
    expect(g.blockers).toContain("Flow SALES-1A-002 (Walk-in enquiries) isn't linked to a processing activity yet (C.3)");
    expect(() => assess(e, lib)).not.toThrow();
  });

  it("block the gate when they point to a deleted activity", () => {
    const e = sampleEngagement();
    e.register.flows[0].activityId = "PA-099";
    expect(assessmentGate(e.register).blockers.some((b) => /PA-099, which does not exist/.test(b))).toBe(true);
  });
});

describe("empty register", () => {
  it("is not ready for testing", () => {
    const e = sampleEngagement();
    e.register = { activities: [], flows: [], systems: [], counterparties: [] };
    expect(assessmentGate(e.register)).toMatchObject({ open: false, blockers: ["No flows mapped yet: there is nothing to test against"] });
  });
});
