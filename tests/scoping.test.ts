import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { loadLibrary } from "../src/library.js";
import { loadQuestionnaire, reconcileScoping, runScoping, validateAnswers, type Answers } from "../src/scoping.js";
import { sampleEngagement, V } from "./fixture.js";

const ROOT = join(import.meta.dirname, "..", "library");
const lib = loadLibrary(ROOT, V);
const q = loadQuestionnaire(ROOT, V, lib);

const base: Answers = {
  B01: ["retail_ecommerce"], B02: "no", B03: "100k-1M", B04: "no", B05: "no", B06: "no", B07: "yes",
  B08: "no", B09: "no", B10: "no", B11: "no", B12: "no", B13: "no", B14: "no",
  B15: ["hr", "sales", "marketing", "finance", "other"], B16: "Online store; mobile app",
};

describe("scoping questionnaire (Part B)", () => {
  it("loads, and covers every overlay in the library", () => {
    expect(q.questions).toHaveLength(16);
    expect(new Set(q.overlay_rules.map((r) => r.overlay))).toEqual(new Set(lib.overlays.keys()));
  });

  it("rejects incomplete or invalid answers", () => {
    const errs = validateAnswers(q, { ...base, B04: "maybe", B13: undefined as any, B99: "x" });
    expect(errs).toEqual(expect.arrayContaining(['B04: invalid option "maybe"', "B13: required", "B99: not a question"]));
    expect(() => runScoping(q, { ...base, B02: "" })).toThrow(/B02: required/);
  });

  it("activates only the employee overlay for a plain retail client", () => {
    const r = runScoping(q, base);
    expect(r.activeOverlays).toEqual(["employee"]);
    expect(r.reasons.employee).toEqual(["B07 = yes"]);
    expect(r.siloSeed).toEqual(["hr", "sales", "marketing", "finance"]);
  });

  it("treats 'unknown' children as active, and records why", () => {
    const r = runScoping(q, { ...base, B04: "unknown" });
    expect(r.activeOverlays).toContain("children");
    expect(r.reasons.children).toEqual(["B04 = unknown"]);
  });

  it("activates through sector as well as direct answers", () => {
    const r = runScoping(q, { ...base, B01: ["banking_payments"] });
    expect(r.activeOverlays).toContain("financial");
    expect(r.followUps.some((f) => /RBI/.test(f))).toBe(true);
  });

  it("flags rather than activates where only an indicator is present", () => {
    const r = runScoping(q, { ...base, B03: ">1M", B10: "unknown" });
    expect(r.activeOverlays).not.toContain("sdf");
    expect(r.flagged.map((f) => f.overlay)).toEqual(expect.arrayContaining(["sdf", "cross_border"]));
  });

  it("raises an age follow-up for edtech even when B04 says no", () => {
    const r = runScoping(q, { ...base, B01: ["education"] });
    expect(r.activeOverlays).not.toContain("children");
    expect(r.followUps.some((f) => /under-18/.test(f))).toBe(true);
  });

  it("reconciles scoping against discovery both ways", () => {
    const e = sampleEngagement();              // register has financial, marketing data and a US CRM
    e.activeOverlays = ["employee", "cctv"];   // as declared at scoping
    const d = reconcileScoping(e, lib);
    const found = d.filter((x) => x.kind === "found_not_declared").map((x) => x.overlay);
    expect(found).toEqual(expect.arrayContaining(["financial", "marketing", "cross_border"]));
    expect(d.find((x) => x.kind === "declared_not_found")?.overlay).toBe("cctv");
  });
});
