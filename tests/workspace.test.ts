import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { assess } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { ENTITY } from "../src/types.js";
import { workItems, workQueue } from "../src/workspace.js";
import { sampleEngagement } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), "1.1.0");
const eng = (overlays: string[] = []) => { const e = sampleEngagement(); e.libraryVersion = "1.1.0"; e.activeOverlays = overlays; return e; };
const rec = (e: ReturnType<typeof eng>, id: string, subject: string, status: "met" | "not_met" | "not_applicable", naReason?: string) =>
  e.obligationResults.push({ obligationId: id, activityId: subject, status, naReason, evidenceIds: [], recordedBy: "associate", libraryVersion: "1.1.0" });

describe("work queue", () => {
  it("lists the company, every activity and every system, with what applies to each", () => {
    const e = eng(["banks"]);
    const q = workQueue(e, lib, assess(e, lib));
    expect(q.map((r) => r.id)).toEqual([ENTITY, "PA-001", "PA-002", "PA-003", "SYS-001", "SYS-002", "SYS-003"]);
    expect(q.every((r) => r.total > 0)).toBe(true);
    expect(q.every((r) => r.recorded === 0)).toBe(true);
  });

  it("gathers DPDPA obligations and sector rules for an activity on one page", () => {
    const e = eng(["commercial_comms"]);
    const items = workItems(e, lib, assess(e, lib), "PA-002");
    expect(items.some((i) => i.source === "dpdpa" && i.id === "OB-02")).toBe(true);   // consent
    expect(items.some((i) => i.source === "sector" && i.id === "TRAI001")).toBe(true);
    expect(items.some((i) => i.source === "control")).toBe(false);
    expect(items.some((i) => i.id === "OB-07")).toBe(false);                         // company-wide, not here
  });

  it("gathers controls and system-level sector rules for a system, with targets and hints", () => {
    const e = eng(["banks"]);
    const items = workItems(e, lib, assess(e, lib), "SYS-002");
    expect(items.find((i) => i.id === "DP-T01")).toMatchObject({ source: "control", technical: true, target: 3 });
    const rbi = items.find((i) => i.id === "RBI011")!;
    expect(rbi.hints[0]).toMatch(/outside India/);
    expect(items.some((i) => i.source === "dpdpa")).toBe(false);
  });

  it("puts company-wide obligations and company-level sector rules on the company page", () => {
    const e = eng([]);
    const items = workItems(e, lib, assess(e, lib), ENTITY);
    expect(items.filter((i) => i.source === "dpdpa").map((i) => i.id)).toEqual(expect.arrayContaining(["OB-07", "OB-09", "OB-17"]));
    expect(items.some((i) => i.id === "CERTIN001")).toBe(true);
    expect(items.some((i) => i.id === "CERTIN002")).toBe(false); // tested per system
  });

  it("counts results, keeps ruled-out rules visible, and links gaps", () => {
    const e = eng(["commercial_comms"]);
    rec(e, "TRAI001", "PA-003", "not_applicable", "No SMS");
    rec(e, "OB-08", "PA-003", "not_met");
    const a = assess(e, lib);
    const items = workItems(e, lib, a, "PA-003");
    expect(items.find((i) => i.id === "TRAI001")).toMatchObject({ recorded: true, status: "not_applicable", naReason: "No SMS" });
    expect(items.find((i) => i.id === "OB-08")?.gapKey).toBe("OB-08|PA-003");
    const row = workQueue(e, lib, a).find((r) => r.id === "PA-003")!;
    expect(row.recorded).toBe(2);
    expect(row.gaps).toBe(1);
  });
});
