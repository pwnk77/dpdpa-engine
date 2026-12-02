import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { assess } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { ENTITY } from "../src/types.js";
import { companyObligations, notApplicableReason, siloViews } from "../src/views.js";
import { ctl, ob, sampleEngagement, V } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), V);

describe("entity-level obligations", () => {
  it("are tested once for the organisation, never per activity", () => {
    const a = assess(sampleEngagement(), lib);
    const keys = a.notAssessed.map((n) => n.key);
    for (const id of ["OB-06", "OB-07", "OB-09", "OB-10", "OB-16", "OB-17"]) {
      expect(keys).toContain(`${id}|${ENTITY}`);
      expect(keys.some((k) => k.startsWith(`${id}|PA-`))).toBe(false);
    }
  });

  it("produce one gap row without the systemic escalator, impact from the whole register", () => {
    const e = sampleEngagement();
    ob(e, "OB-09", ENTITY, "not_met");
    const gaps = assess(e, lib).gaps.filter((g) => g.requirementId === "OB-09");
    expect(gaps).toHaveLength(1);
    expect(gaps[0].scope).toBe("entity");
    expect(gaps[0].escalators).not.toContain("systemic");
    expect(gaps[0].impact).toBe(3); // register holds financial and government ID data
    expect(gaps[0].finding).toMatch(/for the organisation/);
  });

  it("take paired control readings from every system", () => {
    const e = sampleEngagement();
    ob(e, "OB-07", ENTITY, "met", 1);
    ctl(e, "DP-T08", "SYS-003", 2, 1); // HRMS alerting below target
    const a = assess(e, lib);
    expect(a.openObligations.find((o) => o.key === `OB-07|${ENTITY}`)?.note).toMatch(/DP-T08\|SYS-003/);
    expect(a.gaps.find((g) => g.key === "DP-T08|SYS-003")?.linked).toContain(`OB-07|${ENTITY}`);
  });

  it("include the s. 8(9) contact duty (OB-17)", () => {
    expect(lib.obligations.get("OB-17")?.scope).toBe("entity");
    expect(lib.obligations.get("OB-11")?.provision).toMatch(/Rule 11/);
  });
});

describe("company view", () => {
  it("lists every obligation, with a reason where it does not apply", () => {
    const e = sampleEngagement();
    const rows = companyObligations(e, lib, assess(e, lib));
    expect(rows).toHaveLength(17);
    const ob11 = rows.find((r) => r.ob.id === "OB-11")!;
    expect(ob11.applies).toBe(false);
    expect(ob11.reason).toMatch(/children/);
    expect(rows.find((r) => r.ob.id === "OB-14")!.reason).toMatch(/Significant Data Fiduciary overlay is not active/);
  });

  it("rolls activity-level results up across activities", () => {
    const e = sampleEngagement();
    ob(e, "OB-08", "PA-001", "met", 1);
    ob(e, "OB-08", "PA-002", "not_met");
    const row = companyObligations(e, lib, assess(e, lib)).find((r) => r.ob.id === "OB-08")!;
    expect(row.state).toBe("gap");
    expect(row.summary).toBe("Gap in 1 of 3 activities");
    expect(row.counts).toMatchObject({ met: 1, not_met: 1, untested: 1 });
  });

  it("explains conditions in plain language", () => {
    expect(notApplicableReason({ flow_type_in: ["3a"] })).toBe("No flows go to a processor");
    expect(notApplicableReason({ cross_border: true })).toMatch(/cross-border/);
  });
});

describe("silo view", () => {
  it("groups activity-level obligations by silo and matches names loosely", () => {
    const e = sampleEngagement();
    const a = assess(e, lib);
    const views = siloViews(e, lib, a, ["marketing", "hr"]);
    const mkt = views.find((v) => v.silo.toLowerCase() === "marketing")!;
    expect(mkt.activities).toEqual(["PA-002"]);
    expect(mkt.obligations.some((o) => o.ob.id === "OB-02")).toBe(true);
    expect(mkt.obligations.every((o) => o.ob.scope === "activity")).toBe(true);
    expect(views.filter((v) => v.silo.toLowerCase() === "marketing")).toHaveLength(1);
  });
});

describe("open questions", () => {
  it("attach to the gaps whose scoring rests on them, and drop off when resolved", () => {
    const e = sampleEngagement();
    ob(e, "OB-13", "PA-002", "not_met");
    e.openQuestions = [{
      id: "OQ-001", question: "Is the CRM vendor's US support access a transfer?", kind: "legal_interpretation",
      links: ["SYS-002", "OB-13"], assumption: "Treated as a transfer", owner: "Partner", status: "open",
      raisedBy: "associate", raisedOn: "2026-11-30",
    }];
    expect(assess(e, lib).gaps.find((g) => g.key === "OB-13|PA-002")!.openQuestions).toEqual(["OQ-001"]);
    e.openQuestions[0].status = "resolved";
    expect(assess(e, lib).gaps.find((g) => g.key === "OB-13|PA-002")!.openQuestions).toEqual([]);
  });
});
