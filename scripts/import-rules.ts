// Converts the Sector Rules Intake sheet (Rules tab, downloaded as CSV) into a library's sector_rules.yaml.
//   npm run import-rules -- <path/to/rules.csv> <library version, e.g. 1.2.0> [--from 1.1.0] [--use-suggested]
//   --from          create the library version by copying an existing one (libraries are never edited in place
//                   once an engagement uses them; see Part L.3)
//   --use-suggested take the obligation from "Suggested DPDPA obligation" where it is filled, instead of column K
// It refuses to write anything if a row has a value it cannot map, and says which row and why.
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";
import { LICENCE_BY_LABEL } from "../src/licences.js";
import { BUSINESS_BY_LABEL } from "../src/business.js";
import type { Frequency, Period, PeriodUnit, Retention, SectorRule } from "../src/library.js";

// ---- CSV (RFC 4180: quoted fields, "" escapes, newlines inside quotes) ----
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

// ---- Value maps: the sheet's labels to the library's words ----
export const OVERLAY_IDS: Record<string, string> = {
  "core": "core", "banks": "banks", "nbfc/aa": "nbfc_aa", "payments": "payments", "securities": "securities",
  "insurance": "insurance", "telecom": "telecom", "health": "healthcare", "aadhaar use": "aadhaar_use",
  "commercial comms": "commercial_comms", "cloud / vpn / data centre providers": "cloud_vpn_dc",
  "virtual asset providers": "virtual_assets",
};
const TESTED_AT: Record<string, SectorRule["tested_at"]> = { company: "entity", activity: "activity", system: "system" };
const RELATIONSHIP: Record<string, SectorRule["relationship"]> = { stricter: "stricter", same: "same", tension: "tension" };
const STORAGE: Record<string, SectorRule["storage_scope"]> = {
  "primary storage only": "primary", "includes backups": "backups", "includes mirror copies": "mirrors", "not about storage": "none", "": "none",
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function statusOf(v: string): SectorRule["status"] | undefined {
  const s = v.trim().toLowerCase();
  if (s === "in force") return "in_force";
  if (s === "draft") return "draft";
  if (s.startsWith("recommendation")) return "recommendation";
  if (s === "superseded") return "superseded";
}

export function parseDate(v: string): string | undefined | null {
  const s = v.trim();
  if (!s) return undefined;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -,]+(\d{4})$/);
  if (m && MONTHS.includes(m[2].toLowerCase())) return `${m[3]}-${String(MONTHS.indexOf(m[2].toLowerCase()) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // the sheet's locale is en-IN: day first
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null; // present but unreadable
}

// ---- Structured columns ----
const UNIT: Record<string, PeriodUnit> = { hour: "hours", day: "days", month: "months", year: "years" };
function period(amount: string, unit: string): Period {
  return { amount: Number(amount), unit: UNIT[unit.toLowerCase().replace(/s$/, "")] };
}

// "min 5 years | end of business relationship", "max 24 hours | ...", "min 180 days rolling | ...", "policy | ...", "none".
export function parseRetention(v: string): Retention | string | undefined {
  const text = v.trim();
  if (!text) return undefined;
  const [head, ...rest] = text.split("|");
  const trigger = rest.join("|").trim() || undefined;
  const m = head.trim().match(/^(min|max|policy|none)\b\s*(.*)$/i);
  if (!m) return `Retention "${text}" does not start with min, max, policy or none`;
  const kind = m[1].toLowerCase() as Retention["kind"];
  const tail = m[2].trim();
  const p = tail.match(/^(\d+(?:\.\d+)?)\s*(hours?|days?|months?|years?)\b\s*(rolling)?/i);
  const r: Retention = { kind, text, ...(trigger ? { trigger } : {}) };
  if (p) { r.period = period(p[1], p[2]); if (p[3]) r.rolling = true; }
  return r;
}

// "every 6 months; before and after implementation; after major changes | critical and DMZ systems".
export function parseFrequency(v: string): Frequency | string | undefined {
  const text = v.trim();
  if (!text) return undefined;
  const [head, ...rest] = text.split("|");
  const covers = rest.join("|").trim() || undefined;
  const f: Frequency = { events: [], text, ...(covers ? { covers } : {}) };
  const ALIAS: Record<string, string> = { quarterly: "every 3 months", "every quarter": "every 3 months", "half-yearly": "every 6 months",
    "every half year": "every 6 months", annually: "every 12 months", yearly: "every 12 months", "every year": "every 12 months" };
  for (const raw of head.split(";").map((x) => x.trim()).filter(Boolean)) {
    const part = ALIAS[raw.toLowerCase()] ?? raw;
    const m = part.match(/^every\s+(\d+(?:\.\d+)?)\s*(hours?|days?|months?|years?)$/i);
    if (m) { if (f.every) return `How often "${text}" gives two intervals`; f.every = period(m[1], m[2]); }
    else if (/^every\b/i.test(part)) return `How often "${text}": "${part}" is not "every N days / months / years" (or quarterly, half-yearly, annually)`;
    else f.events.push(raw);
  }
  if (!f.every && !f.events.length) return `How often "${text}" has no interval or event`;
  return f;
}

// Rough checks that a rule's wording fits the obligation it is filed under. Warnings only: a person decides.
const RETENTION_WORDS = /\b(retain|retention|preserv\w*|kept for)\b/i;
export function mismatchWarnings(r: SectorRule): string[] {
  const w: string[] = [];
  const text = r.requirement;
  if (r.dpdpa_obligation !== "OB-08" && RETENTION_WORDS.test(text) && !r.retention)
    w.push(`talks about keeping data but is filed under ${r.dpdpa_obligation}; check the obligation, or fill "Retention period (structured)"`);
  if (r.dpdpa_obligation === "OB-08" && !r.retention && RETENTION_WORDS.test(text))
    w.push(`is filed under OB-08 (erasure and retention) but has no "Retention period (structured)"`);
  if (r.dpdpa_obligation === "OB-07" && !/incident|breach|report|notif/i.test(text))
    w.push(`is filed under OB-07 (breach) but does not mention incidents, breaches or reporting`);
  if (r.dpdpa_obligation === "OB-10" && !/grievance|complain|redress/i.test(text))
    w.push(`is filed under OB-10 (grievance) but does not mention grievances or complaints`);
  if (/\b(every|at least once|annual|half-yearly|quarterly)\b/i.test(text) && !r.frequency && r.tested_at !== "activity")
    w.push(`sets a recurring interval but "How often (structured)" is blank`);
  return w;
}

const SUGGESTED = "Suggested DPDPA obligation (playbook numbering)";
const RETENTION = "Retention period (structured)";
const FREQUENCY = "How often (structured)";
const LICENCE_COL = "Licence codes";
const BUSINESS_COL = "Business activity";

const COLUMNS = [
  "Rule ID", "Regulator", "Requirement", "Who it applies to", "Data it covers", "Tested at", "Instrument and clause",
  "How to test", "Evidence", "Relationship to DPDPA", "DPDPA obligation", "Status", "Effective date", "Last verified",
  "New data category needed", "Storage scope", "Ambiguity", "Overlay", "Overlay type", "DPDPA ground for the collection",
] as const;

export function convert(csv: string, opts: { useSuggested?: boolean } = {}): { rules: SectorRule[]; errors: string[]; warnings: string[] } {
  const [header, ...body] = parseCsv(csv);
  const errors: string[] = [], warnings: string[] = [];
  const col = (c: string) => header.findIndex((h) => h.trim() === c);
  const idx = Object.fromEntries(COLUMNS.map((c) => [c, col(c)]));
  const opt = { suggested: col(SUGGESTED), retention: col(RETENTION), frequency: col(FREQUENCY), licences: col(LICENCE_COL), business: col(BUSINESS_COL) };
  if (opts.useSuggested && opt.suggested < 0) errors.push(`--use-suggested given, but there is no "${SUGGESTED}" column`);
  let differ = 0;
  const missing = COLUMNS.filter((c) => idx[c] < 0 && c !== "Overlay type");
  if (missing.length) return { rules: [], errors: [`Missing column(s): ${missing.join(", ")}`], warnings };

  const rules: SectorRule[] = [];
  const seen = new Set<string>();
  body.forEach((cells, i) => {
    const row = i + 2;
    const get = (c: (typeof COLUMNS)[number]) => (idx[c] >= 0 ? (cells[idx[c]] ?? "").trim() : "");
    const getOpt = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");
    const id = get("Rule ID");
    const bad = (msg: string) => errors.push(`Row ${row} (${id || "no ID"}): ${msg}`);
    if (!id) return bad("Rule ID is blank");
    if (seen.has(id)) bad("duplicate Rule ID");
    seen.add(id);

    const tested = TESTED_AT[get("Tested at").toLowerCase()];
    if (!tested) bad(`Tested at "${get("Tested at")}" is not Company, Activity or System`);
    const rel = RELATIONSHIP[get("Relationship to DPDPA").toLowerCase()];
    if (!rel) bad(`Relationship to DPDPA "${get("Relationship to DPDPA")}" is not Stricter, Same or Tension`);
    const status = statusOf(get("Status"));
    if (!status) bad(`Status "${get("Status")}" is not In force, Draft, Recommendation or Superseded`);
    const storage = STORAGE[get("Storage scope").toLowerCase()];
    if (storage === undefined) bad(`Storage scope "${get("Storage scope")}" is not one of the options`);
    const current = get("DPDPA obligation").toUpperCase();
    const suggested = getOpt(opt.suggested).toUpperCase();
    if (suggested && !/^OB-\d{2}$/.test(suggested)) bad(`Suggested DPDPA obligation "${suggested}" is not OB-01 to OB-17`);
    if (suggested && suggested !== current) differ++;
    const ob = opts.useSuggested && suggested ? suggested : current;
    if (!/^OB-\d{2}$/.test(ob)) bad(`DPDPA obligation "${ob}" is not OB-01 to OB-17`);
    const ret = parseRetention(getOpt(opt.retention));
    if (typeof ret === "string") bad(ret);
    else if (ret && (ret.kind === "min" || ret.kind === "max") && !ret.period)
      warnings.push(`Row ${row} (${id}): retention "${ret.text}" has no fixed period; the app cannot compare it automatically`);
    const freq = parseFrequency(getOpt(opt.frequency));
    if (typeof freq === "string") bad(freq);
    const licences = getOpt(opt.licences).split(";").map((x) => x.trim()).filter(Boolean).map((label) => {
      const code = LICENCE_BY_LABEL.get(label.toLowerCase());
      if (!code) bad(`Licence "${label}" is not one of the listed licences (see the Column guide)`);
      return code;
    }).filter((x): x is string => !!x);
    const business = getOpt(opt.business).split(";").map((x) => x.trim()).filter(Boolean).map((label) => {
      const code = BUSINESS_BY_LABEL.get(label.toLowerCase());
      if (!code) bad(`Business activity "${label}" is not one of the listed activities (see the Column guide)`);
      return code;
    }).filter((x): x is string => !!x);
    const overlays = get("Overlay").split(";").map((x) => x.trim()).filter(Boolean).map((label) => {
      const o = OVERLAY_IDS[label.toLowerCase()];
      if (!o) bad(`Overlay "${label}" is not a known overlay`);
      return o;
    }).filter(Boolean);
    if (!overlays.length) bad("Overlay is blank");
    const eff = parseDate(get("Effective date"));
    const ver = parseDate(get("Last verified"));
    if (eff === null) bad(`Effective date "${get("Effective date")}" is not a date`);
    if (ver === null) bad(`Last verified "${get("Last verified")}" is not a date`);
    if (!ver) warnings.push(`Row ${row} (${id}): no Last verified date; the app will show it as unverified`);
    for (const c of ["Requirement", "How to test", "Evidence", "Instrument and clause"] as const)
      if (!get(c)) warnings.push(`Row ${row} (${id}): ${c} is blank`);

    const rule: SectorRule = {
      id, regulator: get("Regulator"), requirement: get("Requirement"), applies_to: get("Who it applies to"),
      data_covered: get("Data it covers"), tested_at: tested, instrument: get("Instrument and clause"),
      test: get("How to test"), evidence: get("Evidence"), relationship: rel, dpdpa_obligation: ob,
      status: status!, effective_date: eff || undefined, last_verified: ver || undefined,
      new_data_category: get("New data category needed") || undefined, storage_scope: storage ?? "none",
      ambiguity: get("Ambiguity") || undefined, overlays, dpdpa_ground: get("DPDPA ground for the collection") || undefined,
      retention: typeof ret === "object" ? ret : undefined, frequency: typeof freq === "object" ? freq : undefined,
      licences: licences.length ? licences : undefined,
      business_activities: business.length ? business : undefined,
    };
    if (/\bunverified\b|to be confirmed/i.test(`${rule.instrument} ${rule.ambiguity ?? ""}`))
      warnings.push(`Row ${row} (${id}): citation marked unverified or to be confirmed`);
    if (/^OB-\d{2}$/.test(ob)) mismatchWarnings(rule).forEach((m) => warnings.push(`Row ${row} (${id}): ${m}`));
    rules.push(rule);
  });
  if (differ && !opts.useSuggested)
    warnings.push(`${differ} rule(s) have a suggested obligation that differs from column K. Column K was used. Copy the suggestions into K once reviewed, or run with --use-suggested.`);
  return { rules, errors, warnings };
}

// ---- CLI ----
if (process.argv[1]?.endsWith("import-rules.ts")) {
  const args = process.argv.slice(2);
  const flag = (f: string) => { const i = args.indexOf(f); if (i < 0) return undefined; const [, v] = args.splice(i, 2); return v ?? ""; };
  const useSuggested = args.includes("--use-suggested");
  if (useSuggested) args.splice(args.indexOf("--use-suggested"), 1);
  const from = flag("--from");
  const [file, version] = args;
  if (!file || !version) { console.error("Usage: npm run import-rules -- <rules.csv> <library version> [--from <version>] [--use-suggested]"); process.exit(1); }
  const { rules, errors, warnings } = convert(readFileSync(file, "utf8"), { useSuggested });
  warnings.forEach((w) => console.warn(`warning: ${w}`));
  if (errors.length) { errors.forEach((e) => console.error(`error: ${e}`)); console.error(`\nNothing written: fix ${errors.length} error(s) in the sheet and export again.`); process.exit(1); }
  const dir = join(process.cwd(), "library", `v${version}`);
  if (!existsSync(dir)) {
    if (!from) { console.error(`library/v${version} does not exist. Add --from <existing version> to create it as a copy.`); process.exit(1); }
    const src = join(process.cwd(), "library", `v${from}`);
    if (!existsSync(src)) { console.error(`library/v${from} does not exist.`); process.exit(1); }
    cpSync(src, dir, { recursive: true });
    const mf = join(dir, "manifest.yaml");
    writeFileSync(mf, readFileSync(mf, "utf8")
      .replace(/^version: .*$/m, `version: "${version}"`)
      .replace(/^source_revision: .*$/m, `source_revision: "${new Date().toISOString().slice(0, 10)}"`));
    console.log(`Created library/v${version} from v${from}`);
  } else if (from) { console.error(`library/v${version} already exists; drop --from.`); process.exit(1); }
  const out = join(dir, "sector_rules.yaml");
  const head = `# Sector rules, imported from the Sector Rules Intake sheet on ${new Date().toISOString().slice(0, 10)}.\n# Do not edit by hand: change the sheet, export the Rules tab as CSV and run the importer again.\n`;
  writeFileSync(out, head + stringify(rules.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined))), { lineWidth: 0 }));
  console.log(`Wrote ${rules.length} rules to ${out}${warnings.length ? ` (${warnings.length} warning(s))` : ""}`);
}
