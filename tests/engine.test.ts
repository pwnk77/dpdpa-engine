import { describe, expect, it } from "vitest";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { activityScope, evaluate, systemScope } from "../src/conditions.js";
import { assess, suggestOverlays } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { assessmentGate, effectiveControlScore, effectiveObligationStatus, RuleViolation } from "../src/rules.js";
import { band, impact, likelihood, targetFor } from "../src/scoring.js";
import { addEvidence, ctl, ob, sampleEngagement, V } from "./fixture.js";

const ROOT = join(import.meta.dirname, "..", "library");
const lib = loadLibrary(ROOT, V);

describe("library", () => {
  it("loads the full v1.0.0 set", () => {
    expect(lib.controls.size).toBe(22);
    expect(lib.obligations.size).toBe(17);
    expect(lib.overlays.size).toBe(10);
  });

  it("refuses a library with a dangling paired control", () => {
    const tmp = mkdtempSync(join(tmpdir(), "lib-"));
    cpSync(ROOT, tmp, { recursive: true });
    const f = join(tmp, `v${V}`, "obligations.yaml");
    writeFileSync(f, readFileSync(f, "utf8").replace("[DP-T12, DP-T22]", "[DP-T99]"));
    expect(() => loadLibrary(tmp, V)).toThrow(/unknown paired control DP-T99/);
  });
});

describe("conditions and targets", () => {
  const e = sampleEngagement();
  it("detects cross-border from US hosting", () => {
    expect(evaluate({ cross_border: true }, systemScope(e.register, "SYS-002", []))).toBe(true);
    expect(evaluate({ cross_border: true }, systemScope(e.register, "SYS-001", []))).toBe(false);
  });
  it("applies E.2 targets by risk tier", () => {
    const hr = systemScope(e.register, "SYS-003", []); // financial + gov ID = high risk
    const shop = systemScope(e.register, "SYS-001", []);
    expect(targetFor(lib, "DP-T03", hr, [])).toBe(3);   // high-risk list
    expect(targetFor(lib, "DP-T03", shop, [])).toBe(2); // not core, not high risk
    expect(targetFor(lib, "DP-T01", shop, [])).toBe(3); // core
    expect(targetFor(lib, "DP-T16", hr, [])).toBe(2);   // outside T01-T13
  });
  it("raises targets through overlays", () => {
    const hr = systemScope(e.register, "SYS-003", ["employee"]);
    expect(targetFor(lib, "DP-T05", hr, ["employee"])).toBe(4);
    const crm = systemScope(e.register, "SYS-002", ["cross_border"]);
    expect(targetFor(lib, "DP-T14", crm, ["cross_border"])).toBe(4);
  });
  it("suggests overlays from register facts", () => {
    const s = suggestOverlays(e, lib);
    expect(s).toEqual(expect.arrayContaining(["employee", "financial", "cross_border", "marketing"]));
    expect(s).not.toContain("children");
  });
});

describe("likelihood (spec fix 2)", () => {
  const r = (score: number, target = 3) => ({ controlId: "DP-T01", systemId: "S", score, target });
  it.each([
    ["met", [r(3)], 1],
    ["met", [r(3, 4)], 2],          // one below target, score 3
    ["met", [r(2)], 3],             // score 2 or below
    ["partial", [r(3)], 2],
    ["not_met", [r(3)], 3],
    ["not_met", [r(1)], 4],         // both absent
    ["unknown", [], 4],
  ] as const)("%s with %j -> %i", (status, readings, expected) => {
    expect(likelihood(status, [...readings]).value).toBe(expected);
  });
  it("uses the weakest link across many paired controls", () => {
    const res = likelihood("met", [r(4), r(3), r(2), r(4)]);
    expect(res.value).toBe(3);
    expect(res.reasons.join(" ")).toMatch(/Weakest/);
  });
});

describe("impact (spec fix 3)", () => {
  const e = sampleEngagement();
  it("bases impact on register fields", () => {
    expect(impact(activityScope(e.register, "PA-003", []), []).value).toBe(3); // financial
    expect(impact(activityScope(e.register, "PA-001", []), []).value).toBe(2);
  });
  it("applies escalators as floors", () => {
    expect(impact(activityScope(e.register, "PA-001", []), ["processor_without_contract"]).value).toBe(3);
    expect(impact(activityScope(e.register, "PA-001", []), ["systemic"]).value).toBe(4);
  });
  it("treats unknown children status as children", () => {
    const e2 = sampleEngagement();
    e2.register.flows[0].children = "unknown";
    expect(impact(activityScope(e2.register, "PA-001", []), []).value).toBe(4);
  });
  it("bands per I.3", () => {
    expect(band(16).band).toBe("Critical");
    expect(band(12).band).toBe("Critical");
    expect(band(9).band).toBe("High");
    expect(band(4).band).toBe("Medium");
    expect(band(3).band).toBe("Low");
  });
});

describe("enforcement rules", () => {
  it("caps a control score by evidence tier", () => {
    const e = sampleEngagement();
    const t4 = addEvidence(e, "DP-T01", 4);
    const r = { controlId: "DP-T01", systemId: "SYS-001", score: 3 as const, evidenceIds: [t4], scoredBy: "TR", scoredByRole: "technical_reviewer" as const, libraryVersion: V };
    expect(effectiveControlScore(r, e.evidence).score).toBe(1);
    expect(effectiveControlScore({ ...r, evidenceIds: [] }, e.evidence).score).toBe(0);
    expect(effectiveControlScore({ ...r, evidenceIds: [addEvidence(e, "DP-T01", 1)] }, e.evidence).score).toBe(3);
  });
  it("ignores evidence filed against a different requirement", () => {
    const e = sampleEngagement();
    const wrong = addEvidence(e, "DP-T02", 1);
    const r = { controlId: "DP-T01", systemId: "SYS-001", score: 3 as const, evidenceIds: [wrong], scoredBy: "TR", scoredByRole: "technical_reviewer" as const, libraryVersion: V };
    expect(effectiveControlScore(r, e.evidence).score).toBe(0);
  });
  it("downgrades 'met' resting on a client statement", () => {
    const e = sampleEngagement();
    const r = { obligationId: "OB-01", activityId: "PA-001", status: "met" as const, evidenceIds: [addEvidence(e, "OB-01", 4)], recordedBy: "A", libraryVersion: V };
    expect(effectiveObligationStatus(r, e.evidence)).toEqual({ status: "not_met", downgraded: true });
  });
  it("blocks technical scores from non-reviewers", () => {
    const e = sampleEngagement();
    e.controlResults.push({ controlId: "DP-T01", systemId: "SYS-001", score: 4, evidenceIds: [], scoredBy: "A", scoredByRole: "associate", libraryVersion: V });
    expect(() => assess(e, lib)).toThrow(RuleViolation);
  });
  it("blocks results scored against another library version", () => {
    const e = sampleEngagement();
    ob(e, "OB-05", "PA-001", "met", 1);
    e.obligationResults[0].libraryVersion = "0.9.0";
    expect(() => assess(e, lib)).toThrow(/L.3/);
  });
  it("holds the Phase 3 gate on unreconciled flows", () => {
    const e = sampleEngagement();
    expect(assessmentGate(e.register).open).toBe(true);
    e.register.flows[1].validation = "silo_reported";
    const g = assessmentGate(e.register);
    expect(g.open).toBe(false);
    expect(g.blockers[0]).toMatch(/MKT-1A-001/);
  });
});

describe("gap derivation (spec fix 1)", () => {
  it("keeps an obligation open when met on paper but its control is below target", () => {
    const e = sampleEngagement();
    ob(e, "OB-08", "PA-001", "met", 2);
    ctl(e, "DP-T09", "SYS-001", 2, 1); // target 3 (core)
    const a = assess(e, lib);
    expect(a.openObligations.map((o) => o.key)).toContain("OB-08|PA-001");
    const g = a.gaps.find((x) => x.key === "DP-T09|SYS-001")!;
    expect(g.kind).toBe("control");
    expect(g.linked).toContain("OB-08|PA-001");
    expect(g.likelihood).toBe(3);
  });

  it("escalates a processor with no contract", () => {
    const e = sampleEngagement();
    ob(e, "OB-12", "PA-003", "not_met");
    const g = assess(e, lib).gaps.find((x) => x.key === "OB-12|PA-003")!;
    expect(g.escalators).toContain("processor_without_contract");
    expect(g.impact).toBe(3);
  });

  it("escalates an activity-level failure across every applicable activity as systemic", () => {
    const e = sampleEngagement();
    for (const pa of ["PA-001", "PA-002", "PA-003"]) ob(e, "OB-08", pa, "not_met");
    const gaps = assess(e, lib).gaps.filter((g) => g.requirementId === "OB-08");
    expect(gaps).toHaveLength(3);
    gaps.forEach((g) => { expect(g.escalators).toContain("systemic"); expect(g.impact).toBe(4); });
  });

  it("marks a gap provisional and lists coverage when paired controls are unscored", () => {
    const e = sampleEngagement();
    ob(e, "OB-02", "PA-002", "partial", 3);
    const a = assess(e, lib);
    expect(a.gaps.find((g) => g.key === "OB-02|PA-002")!.provisional).toBe(true);
    expect(a.notAssessed.some((n) => n.key === "DP-T12|SYS-002")).toBe(true);
  });

  it("only applies conditional obligations where their facts hold", () => {
    const a = assess(sampleEngagement(), lib);
    const keys = a.notAssessed.map((n) => n.key);
    expect(keys).toContain("OB-02|PA-002");     // consent activity
    expect(keys).not.toContain("OB-02|PA-001"); // s7 activity
    expect(keys).toContain("OB-13|PA-002");     // US CRM
    expect(keys.some((k) => k.startsWith("OB-11"))).toBe(false); // no children
    expect(keys.some((k) => k.startsWith("OB-14"))).toBe(false); // sdf overlay off
  });
});
