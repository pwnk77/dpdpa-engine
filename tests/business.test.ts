import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { assess, ruleActive } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { impact } from "../src/scoring.js";
import { registerScope } from "../src/conditions.js";
import { sampleEngagement } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), "1.4.0");

function lender() {
  const e = sampleEngagement();
  e.libraryVersion = "1.4.0";
  e.activeOverlays = ["nbfc_aa"];
  e.licences = ["rbi_nbfc_middle"];
  e.businessActivities = ["digital_lending"];
  e.register.activities[0].businessActivities = ["digital_lending"];
  return e;
}

describe("business activities (v1.4.0)", () => {
  it("applies a lending rule only to activities tagged as digital lending", () => {
    const e = lender();
    const app = assess(e, lib).sectorApplicability.get("RBI004")!;
    expect(app.subjects).toEqual(["PA-001"]);
    expect(app.notApplicable.every((n) => n.auto)).toBe(true);
  });

  it("drops a rule the client's business doesn't involve, and keeps it while B19 is unanswered", () => {
    const e = lender();
    const cards = lib.sectorRules.get("RBI039")!; // payment apps or credit cards
    expect(ruleActive(cards, e.activeOverlays, e.licences, e)).toBe(false);
    expect(ruleActive(cards, e.activeOverlays, e.licences, { ...e, businessActivities: undefined })).toBe(true);
    expect(ruleActive(cards, e.activeOverlays, e.licences, { ...e, businessActivities: ["credit_cards"] })).toBe(true);
  });

  it("leaves activity tagging off for engagements that haven't answered B19", () => {
    const e = lender();
    e.businessActivities = undefined;
    expect(assess(e, lib).sectorApplicability.get("RBI004")!.subjects.length).toBe(e.register.activities.length);
  });

  it("follows B18 for Aadhaar rules", () => {
    const e = lender();
    e.activeOverlays = [...e.activeOverlays, "aadhaar_use"];
    e.register.activities[1].businessActivities = ["aadhaar"];
    expect(assess(e, lib).sectorApplicability.get("UIDAI001")!.subjects).toEqual(["PA-002"]);
  });
});

describe("company-wide impact and children's data", () => {
  it("counts only confirmed children's data for company-wide gaps, and names the unknown flow", () => {
    const e = sampleEngagement();
    for (const f of e.register.flows) f.children = "no";
    for (const a of e.register.activities) a.dataPrincipalCategories = a.dataPrincipalCategories.filter((p) => p !== "children");
    e.register.flows[0].children = "unknown";
    const scope = registerScope(e.register, []);
    expect(impact(scope, []).value).toBe(4);           // activity-style: unknown counts
    const company = impact(scope, [], true);
    expect(company.value).toBeLessThan(4);
    expect(company.reasons.join(" ")).toMatch(/not ruled out on/);
    e.register.flows[0].children = "yes";
    expect(impact(registerScope(e.register, []), [], true).value).toBe(4);
  });
});
