import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { assess } from "../src/gaps.js";
import { loadLibrary } from "../src/library.js";
import { escalatorSuggestions } from "../src/workshop.js";
import { sampleEngagement } from "./fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), "1.0.0");

describe("scoring workshop suggestions", () => {
  it("suggests unauthorised exposure when the finding or evidence mentions it, and not once it's set", () => {
    const e = sampleEngagement();
    e.obligationResults.push({ obligationId: "OB-01", activityId: "PA-002", status: "not_met", note: "Sign-up list was publicly readable for a week", evidenceIds: [], recordedBy: "associate", libraryVersion: "1.0.0" });
    const a = assess(e, lib);
    const s = escalatorSuggestions(e, a.gaps).get("OB-01|PA-002");
    expect(s?.[0]).toMatchObject({ escalator: "unauthorised_exposure" });
    e.escalators.push({ gapKey: "OB-01|PA-002", escalator: "unauthorised_exposure", setBy: "partner", reason: "bucket was public" });
    expect(escalatorSuggestions(e, assess(e, lib).gaps).get("OB-01|PA-002")).toBeUndefined();
  });

  it("suggests channel-wide failure when one requirement fails on several subjects", () => {
    const e = sampleEngagement();
    for (const pa of ["PA-001", "PA-002"])
      e.obligationResults.push({ obligationId: "OB-05", activityId: pa, status: "not_met", evidenceIds: [], recordedBy: "associate", libraryVersion: "1.0.0" });
    const s = escalatorSuggestions(e, assess(e, lib).gaps);
    expect(s.get("OB-05|PA-001")?.some((x) => x.escalator === "channel_wide_failure")).toBe(true);
    expect(s.get("OB-05|PA-002")?.[0].why).toMatch(/2 subjects/);
  });
});
