import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { assess } from "../src/gaps.js";
import { loadLibrary, type SectorRule } from "../src/library.js";
import { describeRetention, migrateFlowRetention, retentionHint, retentionRecorded } from "../src/retention.js";
import { assessmentGate } from "../src/rules.js";
import type { ProcessingActivity } from "../src/types.js";
import { workItems } from "../src/workspace.js";
import { sampleEngagement } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), "1.2.0");
const rule = (retention: SectorRule["retention"]): SectorRule => ({ ...lib.sectorRules.get("RBI003")!, id: "X1", retention });
const act = (retention?: ProcessingActivity["retention"]): ProcessingActivity =>
  ({ id: "PA-9", name: "KYC", lawfulBasis: "s7(b)", dataPrincipalCategories: ["customers"], owner: "", retention });
const min5 = rule({ kind: "min", period: { amount: 5, unit: "years" }, trigger: "end of business relationship", text: "min 5 years | end of business relationship" });

describe("activity retention", () => {
  it("counts as recorded with a period, or 'while the purpose lasts' plus what ends it", () => {
    expect(retentionRecorded({ period: { amount: 3, unit: "years" } })).toBe(true);
    expect(retentionRecorded({ untilPurposeEnds: true })).toBe(false);
    expect(retentionRecorded({ untilPurposeEnds: true, trigger: "account closure" })).toBe(true);
    expect(retentionRecorded(undefined)).toBe(false);
    expect(describeRetention({ period: { amount: 3, unit: "years" }, trigger: "account closure", deletionMethod: "anonymise" }))
      .toBe("Kept 3 years from account closure; then anonymised");
  });

  it("flags an activity with no retention, and retired type 5 flows, before testing", () => {
    const e = sampleEngagement();
    const g = assessmentGate(e.register);
    expect(g.redFlags.some((r) => /PA-002.*no retention/.test(r))).toBe(true);
    expect(g.redFlags.some((r) => /PA-001.*no retention/.test(r))).toBe(false);
    e.register.flows[0].type = "5";
    expect(assessmentGate(e.register).redFlags.some((r) => /type 5.*retired/.test(r))).toBe(true);
  });
});

describe("comparing activity retention with sector rules", () => {
  it("flags a period shorter than a rule's minimum", () => {
    expect(retentionHint(min5, act({ period: { amount: 3, unit: "years" }, trigger: "end of business relationship" }))).toMatch(/at least 5 years.*keeps it 3 years/);
  });
  it("accepts a legal hold that covers the minimum, and checks the clock's start", () => {
    expect(retentionHint(min5, act({ period: { amount: 1, unit: "years" }, trigger: "end of business relationship", legalHold: { law: "PMLA", period: { amount: 5, unit: "years" } } }))).toBeUndefined();
    expect(retentionHint(min5, act({ period: { amount: 6, unit: "years" }, trigger: "account opening" }))).toMatch(/clock starts/);
  });
  it("asks for the law where the activity has no fixed period but a rule sets a minimum", () => {
    expect(retentionHint(min5, act({ untilPurposeEnds: true, trigger: "account closure" }))).toMatch(/record that law/);
  });
  it("flags a period longer than a rule's maximum, and anything stored where a rule says none", () => {
    const max = rule({ kind: "max", period: { amount: 24, unit: "hours" }, text: "max 24 hours" });
    expect(retentionHint(max, act({ period: { amount: 30, unit: "days" } }))).toMatch(/at most 24 hours/);
    expect(retentionHint(rule({ kind: "none", text: "none" }), act({ period: { amount: 1, unit: "days" } }))).toMatch(/must not be stored/);
  });
  it("says when a rule's period can't be compared automatically, and when the activity has none", () => {
    expect(retentionHint(rule({ kind: "min", text: "min lifetime of the patient" }), act({ period: { amount: 3, unit: "years" } }))).toMatch(/compare by hand/);
    expect(retentionHint(min5, act())).toMatch(/no retention recorded/);
    expect(retentionHint(rule({ kind: "policy", text: "policy" }), act())).toBeUndefined();
  });
  it("shows up as a register hint on the rule, and the activity's retention beside OB-08", () => {
    const e = sampleEngagement();
    e.libraryVersion = "1.2.0";
    e.activeOverlays = ["banks"];
    e.includeUnverified = true; // RBI003 has no verification date in this library
    const a = assess(e, lib);
    // RBI003 is tested company-wide, so it is compared with every activity
    expect(a.hints.some((h) => h.key === "RBI003|ENTITY" && h.kind === "retention" && /PA-001 keeps it 3 years/.test(h.text))).toBe(true);
    expect(a.hints.some((h) => h.key === "RBI003|ENTITY" && /PA-003/.test(h.text))).toBe(false); // its 8-year legal hold covers 5 years
    const ob8 = workItems(e, lib, a, "PA-001").find((i) => i.id === "OB-08")!;
    expect(ob8.hints[0]).toMatch(/^Retention: Kept 3 years from delivery of the order/);
    expect(ob8.hints.some((h) => /RBI003 requires keeping at least 5 years/.test(h))).toBe(true);
  });
});

describe("unverified rules", () => {
  it("are left out unless the partner includes them", () => {
    const e = sampleEngagement();
    e.libraryVersion = "1.2.0";
    e.activeOverlays = ["banks"];
    const a = assess(e, lib);
    expect(a.sectorApplicability.has("RBI003")).toBe(false);
    expect(a.hiddenUnverified).toContain("RBI003");
  });
});

describe("moving retention from flows to activities (v0.12)", () => {
  it("carries flow text into the activity's note, once, and keeps a single deletion method", () => {
    const e = sampleEngagement();
    const reg = e.register;
    const f = reg.flows.find((x) => x.activityId === "PA-002")!;
    f.retention = "2 years after last purchase";
    f.deletionMethod = "hard_delete";
    expect(migrateFlowRetention(reg.activities, reg.flows)).toBe(true);
    const a = reg.activities.find((x) => x.id === "PA-002")!;
    expect(a.retention?.note).toContain("2 years after last purchase");
    expect(a.retention?.deletionMethod).toBe("hard_delete");
    expect(f.retention).toBeUndefined();
    expect(migrateFlowRetention(reg.activities, reg.flows)).toBe(false);
  });
});
