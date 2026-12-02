import { describe, expect, it } from "vitest";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { convert, parseCsv, parseDate, parseFrequency, parseRetention } from "../scripts/import-rules.js";
import { assess, ruleActive } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { loadQuestionnaire, runScoping, validateAnswers, type Answers } from "../src/scoping.js";
import { ENTITY, type Engagement, type ObligationResult } from "../src/types.js";
import { companyObligations, freshness, sectorOverview } from "../src/views.js";
import { sampleEngagement } from "./fixture.js";

const ROOT = join(import.meta.dirname, "..", "library");
const V2 = "1.1.0";
const lib = loadLibrary(ROOT, V2);
const CSV = readFileSync(join(import.meta.dirname, "..", "data-import", "sector-rules-2026-12-01.csv"), "utf8");

function engagement(overlays: string[]): Engagement {
  const e = sampleEngagement();
  e.libraryVersion = V2;
  e.activeOverlays = overlays;
  return e;
}
function result(e: Engagement, id: string, subject: string, status: ObligationResult["status"], naReason?: string, tier?: 1 | 2 | 3 | 4) {
  const evidenceIds: string[] = [];
  if (tier) {
    const evId = `EV-S${e.evidence.length + 1}`;
    e.evidence.push({ id: evId, requirementRef: id, location: "vault://x", tier, inspectedBy: "A", inspectedOn: "2026-12-01", shows: "x" });
    evidenceIds.push(evId);
  }
  e.obligationResults.push({ obligationId: id, activityId: subject, status, naReason, evidenceIds, recordedBy: "associate", libraryVersion: V2 });
}

describe("importer", () => {
  it("converts the intake sheet: 95 rules, no errors", () => {
    const { rules, errors } = convert(CSV);
    expect(errors).toEqual([]);
    expect(rules).toHaveLength(95);
    const r = rules.find((x) => x.id === "RBI011")!;
    expect(r).toMatchObject({ tested_at: "system", storage_scope: "backups", overlays: ["banks", "nbfc_aa"], status: "in_force" });
  });

  it("refuses rows it cannot map, naming the row", () => {
    const rows = parseCsv(CSV);
    const h = rows[0];
    rows[1][h.indexOf("Overlay")] = "Fintech";
    rows[2][h.indexOf("Tested at")] = "Department";
    const back = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const { errors } = convert(back);
    expect(errors.some((x) => /Row 2 .*Overlay "Fintech"/.test(x))).toBe(true);
    expect(errors.some((x) => /Row 3 .*Tested at "Department"/.test(x))).toBe(true);
  });

  it("reads structured retention: kind, period, rolling, trigger", () => {
    expect(parseRetention("min 5 years | end of business relationship")).toMatchObject({ kind: "min", period: { amount: 5, unit: "years" }, trigger: "end of business relationship" });
    expect(parseRetention("min 180 days rolling | ICT logs")).toMatchObject({ period: { amount: 180, unit: "days" }, rolling: true });
    expect(parseRetention("max 24 hours | processed abroad")).toMatchObject({ kind: "max", period: { amount: 24, unit: "hours" } });
    expect(parseRetention("policy | logs")).toMatchObject({ kind: "policy" });
    expect(parseRetention("min lifetime of the patient")).not.toHaveProperty("period");
    expect(parseRetention("")).toBeUndefined();
    expect(typeof parseRetention("keep 5 years")).toBe("string");
  });

  it("reads structured frequency: interval, events, what it covers", () => {
    expect(parseFrequency("every 6 months; after major changes | critical systems"))
      .toMatchObject({ every: { amount: 6, unit: "months" }, events: ["after major changes"], covers: "critical systems" });
    expect(parseFrequency("quarterly")).toMatchObject({ every: { amount: 3, unit: "months" } });
    expect(typeof parseFrequency("every fortnight")).toBe("string");
  });

  it("reads the new columns, takes suggested obligations on request, and warns on mismatches", () => {
    const rows = parseCsv(CSV);
    const h = rows[0];
    rows[0] = [...h, "Suggested DPDPA obligation (playbook numbering)", "Retention period (structured)", "How often (structured)"];
    const at = (id: string) => rows.findIndex((r) => r[0] === id);
    for (let i = 1; i < rows.length; i++) rows[i] = [...rows[i], "", "", ""];
    const n = h.length;
    rows[at("RBI003")][n] = "OB-08";
    rows[at("RBI003")][n + 1] = "min 5 years | end of business relationship";
    rows[at("RBI029")][n + 2] = "every 2 years | IS audit";
    const back = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");

    const plain = convert(back);
    expect(plain.errors).toEqual([]);
    expect(plain.rules.find((r) => r.id === "RBI003")!.dpdpa_obligation).toBe(rows[at("RBI003")][h.indexOf("DPDPA obligation")]);
    expect(plain.warnings.some((w) => /differs from column K/.test(w))).toBe(true);

    const fixed = convert(back, { useSuggested: true });
    const r3 = fixed.rules.find((r) => r.id === "RBI003")!;
    expect(r3).toMatchObject({ dpdpa_obligation: "OB-08", retention: { kind: "min", period: { amount: 5, unit: "years" } } });
    expect(fixed.rules.find((r) => r.id === "RBI029")!.frequency).toMatchObject({ every: { amount: 2, unit: "years" } });
    expect(fixed.warnings.some((w) => /RBI003.*talks about keeping data/.test(w))).toBe(false);

    rows[at("RBI003")][n + 1] = "";
    rows[at("RBI003")][n] = "OB-10";
    const wrong = convert(rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n"), { useSuggested: true });
    expect(wrong.warnings.some((w) => /RBI003.*talks about keeping data but is filed under OB-10/.test(w))).toBe(true);

    rows[at("RBI003")][n + 1] = "keep for a while";
    const bad = convert(rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n"));
    expect(bad.errors.some((e) => /Row \d+ \(RBI003\).*min, max, policy or none/.test(e))).toBe(true);
  });

  it("reads the sheet's date formats, day first", () => {
    expect(parseDate("28 Nov 2025")).toBe("2025-11-28");
    expect(parseDate("2025-11-28")).toBe("2025-11-28");
    expect(parseDate("03/04/2026")).toBe("2026-04-03");
    expect(parseDate("")).toBeUndefined();
    expect(parseDate("soon")).toBeNull();
  });
});

describe("library v1.3.0: rules bind specific licences", () => {
  const l3 = loadLibrary(ROOT, "1.3.0");
  const q3 = loadQuestionnaire(ROOT, "1.3.0", l3);
  const answers = (B17: string[]): Answers => ({
    B01: ["securities"], B02: "no", B03: "1k-100k", B04: "no", B05: "no", B06: "yes", B07: "yes", B08: "no", B09: "no",
    B10: "no", B11: "no", B12: "no", B13: "no", B14: "no", B15: ["finance"], B16: "Advisory", B17, B18: ["none"],
  });

  it("asks for specific licences and switches on the sector module from any of them", () => {
    const r = runScoping(q3, answers(["sebi_investment_adviser"]));
    expect(r.activeOverlays).toContain("securities");
    expect(r.licences).toEqual(["sebi_investment_adviser"]);
    expect(runScoping(q3, answers(["rbi_small_finance_bank"])).activeOverlays).toContain("banks");
  });

  it("applies a rule only to the licences it names, and falls back to the overlay until licences are known", () => {
    const ia = l3.sectorRules.get("SEBI019")!, aif = l3.sectorRules.get("SEBI022")!, cscrf = l3.sectorRules.get("SEBI001")!;
    expect(ruleActive(ia, ["securities"], ["sebi_investment_adviser"])).toBe(true);
    expect(ruleActive(aif, ["securities"], ["sebi_investment_adviser"])).toBe(false);
    expect(ruleActive(cscrf, ["securities"], ["sebi_investment_adviser"])).toBe(true);
    expect(ruleActive(aif, ["securities"], undefined)).toBe(true);
    expect(ruleActive(l3.sectorRules.get("SEBI018")!, ["securities"], ["sebi_kra"])).toBe(false); // no listed licence
    expect(ruleActive(l3.sectorRules.get("CERTIN001")!, [], ["sebi_kra"])).toBe(true);            // core, no licences
  });

  it("refuses old B17 answers, so scoping asks again", () => {
    expect(validateAnswers(q3, answers(["sebi_intermediary"])).some((x) => /B17: invalid option/.test(x))).toBe(true);
  });

  it("reads licence labels from the sheet and refuses unknown ones", () => {
    const rows = parseCsv(CSV);
    rows[0] = [...rows[0], "Licence codes"];
    for (let i = 1; i < rows.length; i++) rows[i] = [...rows[i], ""];
    const at = (id: string) => rows.findIndex((r) => r[0] === id);
    rows[at("RBI003")][rows[0].length - 1] = "Commercial bank; NBFC middle layer";
    const csv = (rs: string[][]) => rs.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    expect(convert(csv(rows)).rules.find((r) => r.id === "RBI003")!.licences).toEqual(["rbi_commercial_bank", "rbi_nbfc_middle"]);
    rows[at("RBI003")][rows[0].length - 1] = "Neobank";
    expect(convert(csv(rows)).errors.some((x) => /Licence "Neobank"/.test(x))).toBe(true);
  });
});

describe("library v1.2.0", () => {
  it("loads 111 rules with the playbook's obligation numbering, retention and frequency", () => {
    const l = loadLibrary(ROOT, "1.2.0");
    expect(l.sectorRules.size).toBe(111);
    expect(l.sectorRules.get("RBI003")).toMatchObject({ dpdpa_obligation: "OB-08", retention: { kind: "min", period: { amount: 5, unit: "years" } } });
    expect(l.sectorRules.get("RBI029")!.dpdpa_obligation).toBe("OB-06");
    expect(l.sectorRules.get("RBI044")!.frequency).toMatchObject({ every: { amount: 6, unit: "months" } });
    expect(l.sectorRules.get("UIDAI002")!.retention!.kind).toBe("none");
  });
});

describe("library v1.1.0", () => {
  it("loads 95 sector rules and the sector and activity overlays", () => {
    expect(lib.sectorRules.size).toBe(95);
    expect([...lib.overlays.values()].filter((o) => o.kind === "sector")).toHaveLength(8);
    expect([...lib.overlays.values()].filter((o) => o.kind === "activity")).toHaveLength(3);
  });

  it("refuses a rule pointing to an unknown overlay or obligation", () => {
    const tmp = mkdtempSync(join(tmpdir(), "lib-"));
    cpSync(ROOT, tmp, { recursive: true });
    const f = join(tmp, `v${V2}`, "sector_rules.yaml");
    writeFileSync(f, readFileSync(f, "utf8").replace("dpdpa_obligation: OB-13", "dpdpa_obligation: OB-99"));
    expect(() => loadLibrary(tmp, V2)).toThrow(/unknown DPDPA obligation OB-99/);
  });
});

describe("scoping switches sector overlays on by licence", () => {
  const q = loadQuestionnaire(ROOT, V2, lib);
  const base: Answers = {
    B01: ["banking_payments"], B02: "no", B03: "100k-1M", B04: "no", B05: "no", B06: "yes", B07: "yes",
    B08: "no", B09: "no", B10: "no", B11: "no", B12: "no", B13: "no", B14: "no",
    B15: ["finance"], B16: "Lending app", B17: ["none"], B18: ["none"],
  };
  it("flags, but does not switch on, a sector named without a licence", () => {
    const r = runScoping(q, base);
    expect(r.activeOverlays).not.toContain("banks");
    expect(r.flagged.map((f) => f.overlay)).toEqual(expect.arrayContaining(["banks", "nbfc_aa", "payments"]));
  });
  it("switches on by licence and activity", () => {
    const r = runScoping(q, { ...base, B17: ["rbi_nbfc"], B18: ["uses_or_collects_aadhaar"] });
    expect(r.activeOverlays).toEqual(expect.arrayContaining(["nbfc_aa", "aadhaar_use"]));
    expect(r.reasons.nbfc_aa).toEqual(["B17 includes rbi_nbfc"]);
  });
});

describe("sector rules in the assessment", () => {
  it("apply core rules to every engagement, and no sector rule without its overlay", () => {
    const a = assess(engagement([]), lib);
    expect([...a.sectorApplicability.keys()].sort()).toEqual(["CERTIN001", "CERTIN002", "CERTIN003"]);
    expect(a.notAssessed.map((n) => n.key)).toEqual(expect.arrayContaining([`CERTIN001|${ENTITY}`, "CERTIN002|SYS-001", "CERTIN002|SYS-003"]));
  });

  it("test a system-level rule on every system until a reviewer rules one out, with a reason", () => {
    const e = engagement(["banks"]);
    result(e, "RBI011", "SYS-003", "not_applicable", "HRMS holds no digital lending data");
    const a = assess(e, lib);
    const app = a.sectorApplicability.get("RBI011")!;
    expect(app.subjects).toEqual(["SYS-001", "SYS-002"]);
    expect(app.notApplicable).toEqual([{ subject: "SYS-003", reason: "HRMS holds no digital lending data" }]);
  });

  it("hint where copies sit outside India or a region is not recorded", () => {
    const e = engagement(["banks"]);
    e.register.systems[0].backupRegion = "IN";
    const hints = assess(e, lib).hints.filter((h) => h.key.startsWith("RBI011|"));
    expect(hints.find((h) => h.key === "RBI011|SYS-002")?.text).toMatch(/primary: US.*outside India/);
    expect(hints.find((h) => h.key === "RBI011|SYS-003")?.text).toMatch(/backups: not recorded/);
    expect(hints.some((h) => h.key === "RBI011|SYS-001")).toBe(false);
  });

  it("turn a failure into a scored gap linked to the DPDPA obligation it overlaps", () => {
    const e = engagement(["banks"]);
    result(e, "RBI011", "SYS-002", "not_met");
    const g = assess(e, lib).gaps.find((x) => x.key === "RBI011|SYS-002")!;
    expect(g).toMatchObject({ kind: "sector", scope: "system", regulator: "RBI", advisory: false });
    expect(g.linked).toEqual(["OB-13|PA-002"]);
    expect(g.likelihood).toBe(3);
  });

  it("mark gaps on draft rules as advisory", () => {
    const draft = [...lib.sectorRules.values()].find((r) => r.status === "draft" && r.tested_at === "entity")!;
    const e = engagement(draft.overlays.filter((o) => o !== "core"));
    result(e, draft.id, ENTITY, "not_met");
    expect(assess(e, lib).gaps.find((g) => g.key === `${draft.id}|${ENTITY}`)?.advisory).toBe(true);
  });

  it("apply the evidence rule: a client statement cannot carry 'met'", () => {
    const e = engagement([]);
    result(e, "CERTIN001", ENTITY, "met", undefined, 4);
    const a = assess(e, lib);
    expect(a.sectorStatus.get(`CERTIN001|${ENTITY}`)).toBe("not_met");
  });

  it("hint where a rule expects consent but the activity rests on another ground", () => {
    const rule = [...lib.sectorRules.values()].find((r) => r.tested_at === "activity" && r.dpdpa_ground?.toLowerCase().startsWith("consent") && r.status === "in_force")!;
    const e = engagement(rule.overlays.filter((o) => o !== "core"));
    const hints = assess(e, lib).hints.filter((h) => h.kind === "consent" && h.key.startsWith(`${rule.id}|`));
    expect(hints.map((h) => h.key)).toEqual([`${rule.id}|PA-001`, `${rule.id}|PA-003`]); // PA-002 is on consent
  });

  it("ignore 'not applicable' on a DPDPA obligation", () => {
    const e = engagement([]);
    result(e, "OB-09", ENTITY, "not_applicable", "trying to skip");
    const a = assess(e, lib);
    expect(a.notAssessed.map((n) => n.key)).toContain(`OB-09|${ENTITY}`);
    expect(a.adjustments.some((x) => /OB-09.*ignored/.test(x))).toBe(true);
  });
});

describe("views", () => {
  it("roll sector rules up and show which overlap each DPDPA obligation", () => {
    const e = engagement(["banks"]);
    result(e, "RBI011", "SYS-002", "not_met");
    const a = assess(e, lib);
    const row = sectorOverview(e, lib, a, "2026-12-01").find((r) => r.rule.id === "RBI011")!;
    expect(row.summary).toBe("Gap in 1 of 3 systems");
    const ob13 = companyObligations(e, lib, a).find((r) => r.ob.id === "OB-13")!;
    expect(ob13.sectorRules.map((r) => r.id)).toContain("RBI011");
  });

  it("flag rules not verified in the last 180 days", () => {
    const r = lib.sectorRules.get("RBI011")!;
    expect(freshness(r, "2026-12-01")).toBe("verified");
    expect(freshness(r, "2027-07-01")).toBe("stale");
    expect(freshness(lib.sectorRules.get("RBI001")!, "2026-12-01")).toBe("unverified");
  });
});
