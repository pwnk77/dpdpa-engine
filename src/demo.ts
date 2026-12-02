// Runs the engine on the fictional sample client and prints the gap register.
import { join } from "node:path";
import { assess, suggestOverlays } from "./gaps.js";
import { loadLibrary } from "./library.js";
import { assessmentGate } from "./rules.js";
import { ENTITY } from "./types.js";
import { ctl, ob, sampleEngagement, V } from "../tests/fixture.js";

const lib = loadLibrary(join(import.meta.dirname, "..", "library"), V);
const e = sampleEngagement();

// A partly completed assessment.
ob(e, "OB-01", "PA-002", "met", 4);          // client says yes, no artefact -> downgraded
ob(e, "OB-02", "PA-002", "partial", 3);
ob(e, "OB-08", "PA-001", "met", 2);
ob(e, "OB-12", "PA-003", "not_met");          // payroll processor, no contract
ob(e, "OB-13", "PA-002", "not_met");          // US CRM, no transfer analysis
ob(e, "OB-09", ENTITY, "not_met");          // no rights request process, organisation-wide
ctl(e, "DP-T01", "SYS-003", 1, 4);
ctl(e, "DP-T09", "SYS-001", 2, 1);
ctl(e, "DP-T11", "SYS-001", 1, 3);
ctl(e, "DP-T12", "SYS-002", 3, 4);            // claimed 3 on a statement -> capped to 1
ctl(e, "DP-T14", "SYS-002", 2, 1);

const gate = assessmentGate(e.register);
console.log(`\n${e.client} | library v${e.libraryVersion}`);
console.log(`Phase 3 gate: ${gate.open ? "OPEN" : "BLOCKED"}${gate.redFlags.length ? ` | red flags: ${gate.redFlags.length}` : ""}`);
console.log(`Overlays suggested: ${suggestOverlays(e, lib).join(", ")} | active: ${e.activeOverlays.join(", ")}\n`);

const a = assess(e, lib);
console.log("GAP REGISTER");
console.log("Band      Score  L x I  Key                Finding");
for (const g of a.gaps)
  console.log(`${g.band.padEnd(9)} ${String(g.score).padStart(5)}  ${g.likelihood} x ${g.impact}  ${g.key.padEnd(18)} ${g.finding}${g.provisional ? " [provisional]" : ""}${g.escalators.length ? ` {${g.escalators.join(", ")}}` : ""}`);

console.log("\nOPEN OBLIGATIONS (met on paper, control below target)");
a.openObligations.forEach((o) => console.log(`  ${o.key}: ${o.note}`));
console.log("\nEVIDENCE ADJUSTMENTS");
a.adjustments.forEach((x) => console.log(`  ${x}`));
console.log(`\nNOT YET ASSESSED: ${a.notAssessed.length} applicable obligation/control tests\n`);

const top = a.gaps[0];
console.log(`Workshop view for ${top.key}:`);
top.reasons.forEach((r) => console.log(`  - ${r}`));
