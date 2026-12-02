// Local JSON store for the pilot: one file per engagement in data/engagements/.
// Swap for Postgres later; nothing outside this file knows how data is kept.
import "server-only";
import { migrateFlowRetention } from "../src/retention";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cookies } from "next/headers";
import { loadLibrary, type Library } from "../src/library.js";
import { loadQuestionnaire, type Answers, type Questionnaire } from "../src/scoping.js";
import type { Engagement, Member, Person, Role } from "../src/types.js";
import { ctl, ob, sampleEngagement } from "../tests/fixture.js";

const ROOT = process.cwd();
const LIB_ROOT = join(ROOT, "library");
export const DATA = join(ROOT, "data");
const DIR = join(DATA, "engagements");
const LEGACY = join(DATA, "store.json");
const TEAM = join(DATA, "team.json");
export const DEMO_ID = "ENG-DEMO";
export const CURRENT_LIBRARY = "1.4.0";
// What each library version adds, shown when an engagement is on an older one.
export const LIBRARY_CHANGES: Record<string, string> = {
  "1.1.0": "sector rules (RBI, SEBI, IRDAI, health, UIDAI, TRAI/DoT, CERT-In) and scoping questions B17 and B18",
  "1.2.0": "sector rules re-filed under the correct DPDPA obligations, 16 new RBI and SEBI rules, and structured retention periods and frequencies",
  "1.3.0": "scoping asks for specific licences (e.g. investment adviser, small finance bank, NBFC layer), and each sector rule applies only to the licences it binds. Scoping question B17 must be answered again",
  "1.4.0": "rules for a particular business (digital lending, microfinance, credit cards, payment apps, account aggregator data sharing, Aadhaar, promotional SMS) apply only to clients that do it and to the activities tagged with it. Answer new scoping question B19 and tag activities in the register",
};
export function changesSince(from: string): string {
  return Object.keys(LIBRARY_CHANGES).filter((v) => v.localeCompare(from, undefined, { numeric: true }) > 0)
    .map((v) => `v${v}: ${LIBRARY_CHANGES[v]}`).join("; ");
}
const ID_RE = /^ENG-[A-Z0-9-]{1,20}$/;

export interface LogEntry { at: string; by: Role; who?: string; action: string; target: string; detail?: string }
export interface Store { engagement: Engagement; scopingAnswers?: Answers; createdAt: string; log: LogEntry[]; archived?: boolean }

let libCache: Library | undefined;
let qCache: Questionnaire | undefined;

export function getLibrary(version: string): Library {
  if (!libCache || libCache.manifest.version !== version) libCache = loadLibrary(LIB_ROOT, version);
  return libCache;
}
export function getQuestionnaire(version: string): Questionnaire {
  if (!qCache) qCache = loadQuestionnaire(LIB_ROOT, version, getLibrary(version));
  return qCache;
}

const now = () => new Date().toISOString();
const file = (id: string) => {
  if (!ID_RE.test(id)) throw new Error(`Invalid engagement id ${id}`);
  return join(DIR, `${id}.json`);
};

function demoStore(): Store {
  const e = sampleEngagement();
  e.id = DEMO_ID;
  ob(e, "OB-01", "PA-002", "met", 4);
  ob(e, "OB-02", "PA-002", "partial", 3);
  ob(e, "OB-08", "PA-001", "met", 2);
  ob(e, "OB-12", "PA-003", "not_met");
  ctl(e, "DP-T01", "SYS-003", 1, 4);
  ctl(e, "DP-T09", "SYS-001", 2, 1);
  ctl(e, "DP-T12", "SYS-002", 3, 4);
  ctl(e, "DP-T14", "SYS-002", 2, 1);
  ob(e, "OB-07", "ENTITY", "partial", 2);
  // Demo runs on the current library, with one activity overlay so sector rules show.
  e.libraryVersion = CURRENT_LIBRARY;
  e.activeOverlays = [...e.activeOverlays, "commercial_comms"];
  e.register.systems[0].backupRegion = "IN";
  ob(e, "CERTIN001", "ENTITY", "partial", 2);
  ob(e, "TRAI001", "PA-002", "not_met");
  ob(e, "TRAI001", "PA-003", "not_applicable");
  e.obligationResults[e.obligationResults.length - 1].naReason = "Payroll sends no commercial communications";
  for (const r of [...e.obligationResults, ...e.controlResults]) r.libraryVersion = CURRENT_LIBRARY;
  e.members = [
    { personId: "P-001", roles: ["partner"] },
    { personId: "P-002", roles: ["partner"] },
    { personId: "P-003", roles: ["associate"] },
    { personId: "P-004", roles: ["technical_reviewer"] },
    { personId: "P-005", roles: ["client_lead"] },
  ];
  e.openQuestions = [{
    id: "OQ-001", question: "Does the CRM vendor's support access from the US count as a cross-border transfer?",
    kind: "legal_interpretation", links: ["SYS-002", "OB-13"], assumption: "Treated as a transfer; DP-T14 target 4 applies",
    owner: "Engagement partner", status: "open", raisedBy: "associate", raisedOn: "2026-11-30",
  }];
  return { engagement: e, createdAt: now(), log: [{ at: now(), by: "partner", action: "Created", target: "engagement", detail: "Demo data" }] };
}

// First run: create the folder, move a v0.3 store.json across, and make sure the demo exists.
function ensure() {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  if (existsSync(LEGACY)) {
    const old = JSON.parse(readFileSync(LEGACY, "utf8"));
    old.engagement.id = "ENG-001";
    writeFileSync(file("ENG-001"), JSON.stringify({ ...old, createdAt: now(), log: [{ at: now(), by: "partner", action: "Migrated", target: "engagement", detail: "From v0.3 store.json" }] }, null, 2));
    renameSync(LEGACY, `${LEGACY}.migrated`);
  }
  if (!existsSync(file(DEMO_ID))) writeFileSync(file(DEMO_ID), JSON.stringify(demoStore(), null, 2));
  ensureTeam();
}

// ---- Team ----

const SEED_TEAM: Person[] = [
  { id: "P-001", name: "Admin (rename me)", isAdmin: true, active: true },
  { id: "P-002", name: "Priya Menon", email: "priya@firm.example", isAdmin: false, active: true },
  { id: "P-003", name: "Arjun Rao", email: "arjun@firm.example", isAdmin: false, active: true },
  { id: "P-004", name: "Kavya Iyer", email: "kavya@firm.example", isAdmin: false, active: true },
  { id: "P-005", name: "Rahul Shah", email: "rahul@acme.example", isAdmin: false, active: true },
];

function ensureTeam() {
  if (!existsSync(TEAM)) writeFileSync(TEAM, JSON.stringify({ people: SEED_TEAM }, null, 2));
}

export function readTeam(): Person[] {
  ensureTeam();
  return (JSON.parse(readFileSync(TEAM, "utf8")) as { people: Person[] }).people;
}

export function writeTeam(people: Person[]) {
  writeFileSync(TEAM, JSON.stringify({ people }, null, 2));
}

// Engagements from before v0.10 have no members: the first admin becomes their partner.
function withMembers(s: Store): Store {
  const reg = s.engagement.register;
  migrateFlowRetention(reg.activities, reg.flows); // v0.12; saved with the next write
  if (!s.engagement.members) {
    const admin = readTeam().find((p) => p.isAdmin);
    s.engagement.members = admin ? [{ personId: admin.id, roles: ["partner"] }] : [];
  }
  return s;
}

export async function currentPerson(): Promise<Person> {
  const team = readTeam();
  const id = (await cookies()).get("person")?.value;
  return team.find((p) => p.id === id && p.active) ?? team.find((p) => p.isAdmin && p.active) ?? team[0];
}

export function memberOf(e: Engagement, personId: string): Member | undefined {
  return e.members?.find((m) => m.personId === personId);
}

export function listEngagements(): Store[] {
  ensure();
  return readdirSync(DIR).filter((f) => f.endsWith(".json") && statSync(join(DIR, f)).isFile())
    .map((f) => withMembers(JSON.parse(readFileSync(join(DIR, f), "utf8")) as Store))
    .sort((a, b) => (a.engagement.id === DEMO_ID ? 1 : b.engagement.id === DEMO_ID ? -1 : b.createdAt.localeCompare(a.createdAt)));
}

// Engagements this person may open: those they are on, or all of them for an admin.
// The demo is a sandbox: everyone can view it; only its team can change it.
export function visibleTo(person: Person, all = listEngagements()): Store[] {
  return person.isAdmin ? all : all.filter((s) => s.engagement.id === DEMO_ID || memberOf(s.engagement, person.id));
}

export async function currentEngagementId(): Promise<string> {
  ensure();
  const person = await currentPerson();
  const visible = visibleTo(person);
  const id = (await cookies()).get("eng")?.value;
  if (id && visible.some((s) => s.engagement.id === id)) return id;
  return visible.find((s) => !s.archived)?.engagement.id ?? visible[0]?.engagement.id ?? DEMO_ID;
}

export async function readStore(): Promise<Store> {
  const id = await currentEngagementId();
  return withMembers(JSON.parse(readFileSync(file(id), "utf8")) as Store);
}

// Every write records who did what: the person's name and the role they acted in.
// The log is append-only from the app's side.
export async function writeStore(s: Store, entry?: Omit<LogEntry, "at" | "who">) {
  if (entry) s.log.push({ at: now(), who: (await currentPerson()).name, ...entry });
  writeFileSync(file(s.engagement.id), JSON.stringify(s, null, 2));
}

export async function createEngagement(client: string, by: Role, creatorId: string): Promise<string> {
  ensure();
  const ids = readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""));
  const id = nextId("ENG-", ids);
  const s: Store = {
    engagement: {
      id, client, libraryVersion: CURRENT_LIBRARY, activeOverlays: [],
      register: { activities: [], flows: [], systems: [], counterparties: [] },
      evidence: [], obligationResults: [], controlResults: [], escalators: [],
    },
    createdAt: now(),
    log: [],
  };
  s.engagement.members = [{ personId: creatorId, roles: ["partner"] }];
  await writeStore(s, { by, action: "Created", target: "engagement", detail: `${client}; creator added as partner` });
  return id;
}

// Deleting moves the file aside, so a mistaken delete can be recovered from data/engagements/_deleted.
export function removeEngagementFile(id: string) {
  const bin = join(DIR, "_deleted");
  if (!existsSync(bin)) mkdirSync(bin, { recursive: true });
  const stamp = now().replace(/[:.]/g, "-");
  renameSync(file(id), join(bin, `${id}-${stamp}.json`));
  const ev = join(DATA, "evidence", id);
  if (existsSync(ev)) renameSync(ev, join(bin, `${id}-${stamp}-evidence`));
}

export function readEngagement(id: string): Store {
  return withMembers(JSON.parse(readFileSync(file(id), "utf8")) as Store);
}

// Clears every engagement (and, if asked, the team) by moving the files into data/_cleared/<time>/.
// Nothing is erased: the folder can be restored by hand, or deleted once you're sure.
// The demo and, if the team was cleared, the starting team are recreated on the next page load.
export function clearAllData(resetTeam: boolean): string {
  const stamp = now().replace(/[:.]/g, "-");
  const dest = join(DATA, "_cleared", stamp);
  mkdirSync(dest, { recursive: true });
  if (existsSync(DIR)) renameSync(DIR, join(dest, "engagements"));
  if (existsSync(join(DATA, "evidence"))) renameSync(join(DATA, "evidence"), join(dest, "evidence"));
  for (const f of ["store.json", "store.json.migrated", ...(resetTeam ? ["team.json"] : [])])
    if (existsSync(join(DATA, f))) renameSync(join(DATA, f), join(dest, f));
  return join("data", "_cleared", stamp);
}

export function resetDemo() { writeFileSync(file(DEMO_ID), JSON.stringify(demoStore(), null, 2)); }

export const ROLES: Role[] = ["partner", "associate", "technical_reviewer", "engagement_manager", "client_lead"];

// The role the current person is acting in on the open engagement. Someone with several roles
// chooses one in the sidebar. Someone not on the engagement (an admin looking in) acts as nobody:
// writes are refused (lib/actions.ts) and screens show the most restricted view.
export async function currentRole(): Promise<Role> {
  const person = await currentPerson();
  const s = await readStore();
  const roles = memberOf(s.engagement, person.id)?.roles ?? [];
  const chosen = (await cookies()).get("role")?.value as Role | undefined;
  if (chosen && roles.includes(chosen)) return chosen;
  return roles[0] ?? "client_lead";
}

export async function currentActor(): Promise<{ person: Person; role: Role; member: boolean; roles: Role[] }> {
  const person = await currentPerson();
  const s = await readStore();
  const roles = memberOf(s.engagement, person.id)?.roles ?? [];
  return { person, role: await currentRole(), member: roles.length > 0, roles };
}

export const ROLE_LABEL: Record<Role, string> = {
  partner: "Partner", associate: "Associate", technical_reviewer: "Technical reviewer",
  engagement_manager: "Engagement manager", client_lead: "Client lead",
};

export function nextId(prefix: string, existing: string[]): string {
  const n = existing.filter((id) => id.startsWith(prefix)).map((id) => parseInt(id.slice(prefix.length), 10) || 0);
  return `${prefix}${String(Math.max(0, ...n) + 1).padStart(3, "0")}`;
}
