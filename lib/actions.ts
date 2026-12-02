"use server";
// Every write goes through here, is checked by the engine's rules, and is logged.
import { saveUpload, setAside } from "./evidenceFiles";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertCanRaiseControl, assertCanRecordControl, RuleViolation } from "../src/rules.js";
import { runScoping, validateAnswers, type Answers } from "../src/scoping.js";
import type {
  ActivityRetention, DeletionMethod, RetentionUnit,
  ControlResult, Counterparty, CounterpartyRole, DataCategory, Evidence, Flow, FlowType, LawfulBasis,
  ObligationResult, ObligationStatus, OpenQuestion, ProcessingActivity, Role, System, TriState, ValidationStatus, VolumeBand,
} from "../src/types.js";
import { UNASSIGNED, type ClientProfile, type Escalator } from "../src/types.js";
import {
  currentActor, currentPerson, memberOf, readTeam, writeTeam,
  createEngagement, CURRENT_LIBRARY, currentEngagementId, currentRole, DEMO_ID, getLibrary, getQuestionnaire, listEngagements, nextId,
  clearAllData, readEngagement, readStore, removeEngagementFile, ROLE_LABEL,
  resetDemo, ROLES, writeStore, type Store,
} from "./store";

const list = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const csv = (fd: FormData, k: string) => str(fd, k).split(",").map((x) => x.trim()).filter(Boolean);

// A "#id" in a return path becomes ?at=id as well, so the page scrolls back to that item (ScrollTo).
function withAt(path: string, extra = ""): string {
  const [base, hash] = path.split("#");
  const params = [extra, hash ? `at=${encodeURIComponent(hash)}` : ""].filter(Boolean).join("&");
  return `${base}${params ? (base.includes("?") ? "&" : "?") + params : ""}${hash ? `#${hash}` : ""}`;
}
function fail(path: string, msg: string): never {
  redirect(withAt(path, `error=${encodeURIComponent(msg)}`));
}
function done(path: string): never {
  revalidatePath("/", "layout");
  redirect(withAt(path));
}

// Short description of what changed between two versions of a record, for the log.
function diff(before: object, after: object): string {
  const b = before as Record<string, unknown>, a = after as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const changed = keys.filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  return changed.length
    ? changed.map((k) => `${k}: ${JSON.stringify(b[k] ?? null)} → ${JSON.stringify(a[k] ?? null)}`).join("; ")
    : "no changes";
}

// ---- Session ----

// ---- Session: who is working, and in which role ----
// No sign-in yet: choosing a name stands in for it (pilot). Real sign-in replaces only this.

export async function setPerson(fd: FormData) {
  const id = str(fd, "person");
  if (readTeam().some((p) => p.id === id && p.active)) {
    const jar = await cookies();
    jar.set("person", id);
    jar.delete("role");
  }
  revalidatePath("/", "layout");
}

export async function setRole(fd: FormData) {
  const role = str(fd, "role") as Role;
  if (ROLES.includes(role)) (await cookies()).set("role", role);
  revalidatePath("/", "layout");
}

// The page the request came from, so a refusal shows where the person is.
async function here(): Promise<string> {
  const ref = (await headers()).get("referer");
  if (!ref) return "/";
  try { const u = new URL(ref); u.searchParams.delete("error"); u.searchParams.delete("at"); return `${u.pathname}${u.search}`; } catch { return "/"; }
}

// Every change to an engagement goes through here: only its members may change it.
async function writer(back?: string): Promise<Role> {
  const a = await currentActor();
  if (!a.member) fail(back ?? await here(), `${a.person.name} isn't on this engagement's team, so can only view it. A partner or admin can add them under Client profile → Engagement team.`);
  return a.role;
}

export async function switchEngagement(fd: FormData) {
  (await cookies()).set("eng", str(fd, "id"));
  done(str(fd, "to") || "/dashboard");
}

export async function newEngagement(fd: FormData) {
  const client = str(fd, "client");
  if (!client) fail("/engagements", "Client name is required");
  const person = await currentPerson();
  const id = await createEngagement(client, "partner", person.id);
  (await cookies()).set("eng", id);
  done("/scoping");
}

export async function renameEngagement(fd: FormData) {
  const client = str(fd, "client");
  if (!client) fail("/engagements", "Client name is required");
  const s = await readStore();
  const before = s.engagement.client;
  s.engagement.client = client;
  await writeStore(s, { by: await writer(), action: "Renamed", target: "engagement", detail: `${before} → ${client}` });
  done("/engagements");
}

export async function resetDemoAction() {
  if ((await currentEngagementId()) !== DEMO_ID) fail("/dashboard", "Only the demo engagement can be reset");
  resetDemo();
  done("/dashboard");
}

// ---- Scoping (Part B) ----

export async function saveScoping(fd: FormData) {
  if ((await writer("/scoping")) === "client_lead") fail("/scoping", "The engagement team records scoping; client leads confirm the facts (K.2).");
  const s = await readStore();
  const q = getQuestionnaire(s.engagement.libraryVersion);
  const answers: Answers = {};
  for (const question of q.questions)
    answers[question.id] = question.type === "multi" ? list(fd, question.id) : str(fd, question.id);
  // Answers are always kept, so a missing or wrong answer never costs the rest of the form.
  s.scopingAnswers = answers;
  const errors = validateAnswers(q, answers);
  if (errors.length) {
    await writeStore(s, { by: await writer(), action: "Saved scoping draft", target: "scoping", detail: `${errors.length} answer(s) outstanding; overlays unchanged` });
    done(`/scoping?draft=1#q-${errors[0].split(":")[0]}`);
  }
  const result = runScoping(q, answers);
  const before = s.engagement.activeOverlays;
  s.engagement.activeOverlays = result.activeOverlays;
  s.engagement.licences = result.licences;
  s.engagement.businessActivities = result.businessActivities;
  await writeStore(s, { by: await writer(), action: "Saved scoping", target: "scoping", detail: `overlays: ${before.join(", ") || "none"} → ${result.activeOverlays.join(", ") || "none"}` });
  done("/scoping?saved=1");
}

// ---- Register (Part D): upsert and guarded delete ----

async function registerWrite(fd: FormData, fn: (s: Store, role: Role) => { action: string; target: string; detail?: string }) {
  const s = await readStore();
  const role = await writer();
  if (role === "client_lead") fail(str(fd, "back") || "/register", "The engagement team maintains the register; client leads confirm facts (K.2).");
  const entry = fn(s, role);
  await writeStore(s, { by: role, ...entry });
}

// The activity form's retention fields. Returns undefined when nothing was filled in.
function retentionFrom(fd: FormData, back: string): ActivityRetention | undefined {
  const num = (k: string) => { const v = str(fd, k); return v ? Number(v) : undefined; };
  const unit = (k: string) => (str(fd, k) || "years") as RetentionUnit;
  const amount = num("retAmount"), lawAmount = num("retLawAmount");
  for (const [v, label] of [[amount, "Kept for"], [lawAmount, "The legal period"]] as const)
    if (v !== undefined && !(Number.isInteger(v) && v > 0)) fail(back, `${label} must be a whole number above zero`);
  const untilPurposeEnds = fd.get("retUntilPurpose") === "on";
  if (untilPurposeEnds && amount) fail(back, "Give either a period or \"kept while the purpose lasts\", not both");
  const law = str(fd, "retLaw");
  if (lawAmount && !law) fail(back, "Say which law requires keeping the data longer");
  const r: ActivityRetention = {
    ...(amount ? { period: { amount, unit: unit("retUnit") } } : {}),
    ...(untilPurposeEnds ? { untilPurposeEnds } : {}),
    ...(str(fd, "retTrigger") ? { trigger: str(fd, "retTrigger") } : {}),
    ...(law ? { legalHold: { law, ...(lawAmount ? { period: { amount: lawAmount, unit: unit("retLawUnit") } } : {}) } } : {}),
    ...(str(fd, "retDeletion") ? { deletionMethod: str(fd, "retDeletion") as DeletionMethod } : {}),
    ...(str(fd, "retNote") ? { note: str(fd, "retNote") } : {}),
  };
  return Object.keys(r).length ? r : undefined;
}

export async function upsertActivity(fd: FormData) {
  const id = str(fd, "id");
  const name = str(fd, "name");
  const back = id ? `/register/activity/${id}` : "/register";
  if (!name) fail(back, "Activity name and purpose are required");
  const retention = retentionFrom(fd, back);
  await registerWrite(fd, (s) => {
    const reg = s.engagement.register;
    // Data categories and silos are not stored on the activity: they come from its flows.
    const rec: ProcessingActivity = {
      id: id || nextId("PA-", reg.activities.map((x) => x.id)),
      name,
      lawfulBasis: (str(fd, "lawfulBasis") || "unknown") as LawfulBasis | "unknown",
      dataPrincipalCategories: csv(fd, "principals"),
      owner: str(fd, "owner"),
      retention,
      businessActivities: fd.getAll("business").map(String).filter(Boolean),
    };
    const i = reg.activities.findIndex((x) => x.id === id);
    if (i >= 0) { const d = diff(reg.activities[i], rec); reg.activities[i] = rec; return { action: "Edited", target: rec.id, detail: d }; }
    reg.activities.push(rec);
    return { action: "Added", target: rec.id, detail: name };
  });
  done("/register");
}

export async function deleteActivity(fd: FormData) {
  const id = str(fd, "id");
  const back = str(fd, "back") || "/register";
  const s = await readStore();
  if ((await writer()) === "client_lead") fail(back, "The engagement team maintains the register; client leads confirm facts (K.2).");
  const uses = s.engagement.register.flows.filter((f) => f.activityId === id).map((f) => f.id);
  if (uses.length) fail(back, `Can't delete ${id}: flows ${uses.join(", ")} belong to it. Delete them or move them to another activity first.`);
  const results = s.engagement.obligationResults.filter((r) => r.activityId === id).length;
  s.engagement.register.activities = s.engagement.register.activities.filter((a) => a.id !== id);
  s.engagement.obligationResults = s.engagement.obligationResults.filter((r) => r.activityId !== id);
  await writeStore(s, { by: await writer(), action: "Deleted", target: id, detail: results ? `${results} obligation result(s) removed with it` : undefined });
  done(back.startsWith("/register/activity/") ? "/register" : back);
}

export async function upsertFlow(fd: FormData) {
  const id = str(fd, "id");
  const back = id ? `/register/flow/${id}` : `/register/new-flow?activity=${encodeURIComponent(str(fd, "activityId"))}`;
  const silo = str(fd, "silo");
  const type = str(fd, "type") as FlowType;
  const activityId = str(fd, "activityId");
  const name = str(fd, "name");
  if (!name) fail(back, "Give the flow a name that says what it is, e.g. \"Bank details for salary\"");
  if (!silo || !type || !activityId) fail(back, "Silo, flow type and activity are required");
  if (!["yes", "no", "unknown"].includes(str(fd, "children")))
    fail(back, "Record whether the flow holds children's data. Unknown is allowed but must be chosen (K.2).");
  await registerWrite(fd, (s) => {
    const reg = s.engagement.register;
    const existing = reg.flows.find((x) => x.id === id);
    const letters = silo.toUpperCase().replace(/[^A-Z]/g, "");
    const prefix = `${letters.length <= 5 ? letters : letters.slice(0, 4)}-${type.toUpperCase()}-`;
    const counterpartyId = str(fd, "counterpartyId") || undefined;
    const rec: Flow = {
      id: existing?.id ?? nextId(prefix, reg.flows.map((x) => x.id)),
      name, silo, type, activityId,
      source: str(fd, "source") || (type.startsWith("1") ? "data_principal" : silo),
      destination: str(fd, "destination") || counterpartyId || silo,
      counterpartyId,
      contractRef: str(fd, "contractRef") || (type === "3a" ? "none" : undefined),
      dataCategories: list(fd, "dataCategories") as DataCategory[],
      children: str(fd, "children") as TriState,
      volume: (str(fd, "volume") || "<1k") as VolumeBand,
      retentionException: str(fd, "retentionException") || undefined,
      systems: list(fd, "systems"),
      // An edited flow goes back to silo-reported: the change has not been reconciled.
      validation: "silo_reported",
    };
    if (existing) {
      const d = diff(existing, rec);
      reg.flows[reg.flows.indexOf(existing)] = rec;
      return { action: "Edited", target: rec.id, detail: `${d}. Validation reset to silo-reported.` };
    }
    reg.flows.push(rec);
    return { action: "Added", target: rec.id, detail: `${name} (${type} for ${activityId === UNASSIGNED ? "no activity yet" : activityId})` };
  });
  done(`/register#${activityId}`);
}

export async function deleteFlow(fd: FormData) {
  const id = str(fd, "id");
  const back = str(fd, "back") || "/register?view=flows";
  if ((await writer()) === "client_lead") fail(back, "The engagement team maintains the register; client leads confirm facts (K.2).");
  await registerWrite(fd, (s) => {
    const f = s.engagement.register.flows.find((x) => x.id === id);
    s.engagement.register.flows = s.engagement.register.flows.filter((x) => x.id !== id);
    return { action: "Deleted", target: id, detail: f?.name };
  });
  done(back.startsWith("/register/flow/") ? "/register" : back);
}

export async function setFlowValidation(fd: FormData) {
  const id = str(fd, "flowId");
  const v = str(fd, "validation") as ValidationStatus;
  await registerWrite(fd, (s) => {
    const f = s.engagement.register.flows.find((x) => x.id === id);
    const before = f?.validation;
    if (f) f.validation = v;
    return { action: "Validation", target: id, detail: `${before} → ${v}` };
  });
  done(str(fd, "back") || "/register");
}

export async function upsertSystem(fd: FormData) {
  const id = str(fd, "id");
  const back = id ? `/register/system/${id}` : "/register";
  const name = str(fd, "name");
  if ((await writer()) !== "technical_reviewer")
    fail(back, "System records are completed by the technical reviewer, not the silo point of contact (D.3).");
  if (!name) fail(back, "System name is required");
  await registerWrite(fd, (s) => {
    const reg = s.engagement.register;
    const rec: System = {
      id: id || nextId("SYS-", reg.systems.map((x) => x.id)),
      name,
      owner: str(fd, "owner"),
      hostingRegion: str(fd, "hostingRegion").toUpperCase() || undefined,
      backupRegion: str(fd, "backupRegion").toUpperCase() || undefined,
      replicaRegions: csv(fd, "replicaRegions").map((x) => x.toUpperCase()).filter(Boolean),
      vendorCounterpartyId: str(fd, "vendor") || undefined,
      dataClassification: list(fd, "dataCategories") as DataCategory[],
    };
    const i = reg.systems.findIndex((x) => x.id === id);
    if (i >= 0) { const d = diff(reg.systems[i], rec); reg.systems[i] = rec; return { action: "Edited", target: rec.id, detail: d }; }
    reg.systems.push(rec);
    return { action: "Added", target: rec.id, detail: name };
  });
  done("/register?view=systems");
}

export async function deleteSystem(fd: FormData) {
  const id = str(fd, "id");
  const back = str(fd, "back") || "/register?view=systems";
  const s = await readStore();
  if ((await writer()) !== "technical_reviewer")
    fail(back, "System records are maintained by the technical reviewer (D.3). Ask the engagement's technical reviewer, or work as them in the sidebar.");
  const uses = s.engagement.register.flows.filter((f) => f.systems.includes(id)).map((f) => f.id);
  if (uses.length) fail(back, `Can't delete ${id}: flows ${uses.join(", ")} use it. Untick it on those flows first.`);
  const results = s.engagement.controlResults.filter((r) => r.systemId === id).length;
  s.engagement.register.systems = s.engagement.register.systems.filter((x) => x.id !== id);
  s.engagement.controlResults = s.engagement.controlResults.filter((r) => r.systemId !== id);
  await writeStore(s, { by: await writer(), action: "Deleted", target: id, detail: results ? `${results} control result(s) removed with it` : undefined });
  done(back.startsWith("/register/system/") ? "/register?view=systems" : back);
}

export async function upsertCounterparty(fd: FormData) {
  const id = str(fd, "id");
  const back = id ? `/register/counterparty/${id}` : "/register";
  const name = str(fd, "name");
  if (!name) fail(back, "Counterparty name is required");
  await registerWrite(fd, (s) => {
    const reg = s.engagement.register;
    const rec: Counterparty = {
      id: id || nextId("CP-", reg.counterparties.map((x) => x.id)),
      name,
      role: (str(fd, "role") || "processor") as CounterpartyRole,
      country: str(fd, "country").toUpperCase() || undefined,
    };
    const i = reg.counterparties.findIndex((x) => x.id === id);
    if (i >= 0) { const d = diff(reg.counterparties[i], rec); reg.counterparties[i] = rec; return { action: "Edited", target: rec.id, detail: d }; }
    reg.counterparties.push(rec);
    return { action: "Added", target: rec.id, detail: `${name} (${rec.role})` };
  });
  done("/register?view=counterparties");
}

export async function deleteCounterparty(fd: FormData) {
  const id = str(fd, "id");
  const back = str(fd, "back") || "/register?view=counterparties";
  if ((await writer()) === "client_lead") fail(back, "The engagement team maintains the register; client leads confirm facts (K.2).");
  const s = await readStore();
  const reg = s.engagement.register;
  const uses = [
    ...reg.flows.filter((f) => f.counterpartyId === id).map((f) => f.id),
    ...reg.systems.filter((x) => x.vendorCounterpartyId === id).map((x) => x.id),
  ];
  if (uses.length) fail(back, `Can't delete ${id}: ${uses.join(", ")} point to it. Change those first.`);
  reg.counterparties = reg.counterparties.filter((c) => c.id !== id);
  await writeStore(s, { by: await writer(), action: "Deleted", target: id });
  done(back.startsWith("/register/counterparty/") ? "/register?view=counterparties" : back);
}

// ---- Evidence + results (Parts E, F, G) ----

// Evidence is kept when a location, a description or a file is given; an empty form adds nothing.
async function makeEvidence(s: Store, fd: FormData, requirementRef: string, inspector: string, back: string): Promise<Evidence | undefined> {
  const shows = str(fd, "evShows");
  const upload = fd.get("evFile");
  const hasFile = upload instanceof File && upload.size > 0;
  const location = str(fd, "evLocation") || (hasFile ? "Attached file" : shows ? "Not given" : "");
  if (!location) return undefined;
  const id = nextId("EV-", s.engagement.evidence.map((x) => x.id));
  let file: Evidence["file"];
  if (hasFile) {
    const saved = await saveUpload(s.engagement.id, id, upload as File);
    if (typeof saved === "string") fail(back, saved);
    file = saved;
  }
  const ev: Evidence = {
    id, requirementRef, location,
    tier: Number(str(fd, "evTier")) as Evidence["tier"],
    inspectedBy: inspector,
    inspectedOn: new Date().toISOString().slice(0, 10),
    shows,
    limitation: str(fd, "evLimitation") || undefined,
    ...(file ? { file } : {}),
  };
  s.engagement.evidence.push(ev);
  return ev;
}

export async function recordObligation(fd: FormData) {
  const role = await writer();
  const obligationId = str(fd, "obligationId");
  const activityId = str(fd, "activityId");
  const back = str(fd, "back") || `/assessment#${obligationId}-${activityId}`;
  if (role === "client_lead") fail(back, "Client leads confirm facts; they do not record test results (K.2)");
  const s = await readStore();
  const ev = await makeEvidence(s, fd, obligationId, role, back);
  const status = str(fd, "status") as ObligationStatus;
  const existing = s.engagement.obligationResults.find((r) => r.obligationId === obligationId && r.activityId === activityId);
  const before = existing?.status;
  if (existing) {
    existing.status = status;
    existing.note = str(fd, "note") || undefined;
    if (ev) existing.evidenceIds.push(ev.id);
    existing.recordedBy = role;
  } else {
    s.engagement.obligationResults.push({
      obligationId, activityId, status, note: str(fd, "note") || undefined, evidenceIds: ev ? [ev.id] : [],
      recordedBy: role, libraryVersion: s.engagement.libraryVersion,
    });
  }
  await writeStore(s, { by: role, action: "Obligation result", target: `${obligationId}|${activityId}`, detail: `${before ?? "untested"} → ${status}${ev ? `; evidence ${ev.id} tier ${ev.tier}` : ""}` });
  done(back);
}

export async function recordControl(fd: FormData) {
  const role = await writer();
  const controlId = str(fd, "controlId");
  const systemId = str(fd, "systemId");
  const custom = str(fd, "back");
  const back = custom || `/controls/${systemId}/${controlId}`;
  const s = await readStore();
  const next: ControlResult = {
    controlId, systemId, score: Number(str(fd, "score")) as ControlResult["score"],
    evidenceIds: [], scoredBy: role, scoredByRole: role, libraryVersion: s.engagement.libraryVersion,
  };
  const prev = s.engagement.controlResults.find((r) => r.controlId === controlId && r.systemId === systemId);
  try {
    assertCanRecordControl(next);
    if (prev) assertCanRaiseControl(prev, next, role);
  } catch (e) {
    if (e instanceof RuleViolation) fail(back, e.message);
    throw e;
  }
  const ev = await makeEvidence(s, fd, controlId, role, back);
  const before = prev?.score;
  if (prev) {
    prev.score = next.score;
    prev.scoredBy = role;
    prev.scoredByRole = role;
    prev.note = str(fd, "note") || undefined;
    if (ev) prev.evidenceIds.push(ev.id);
  } else {
    s.engagement.controlResults.push({ ...next, note: str(fd, "note") || undefined, evidenceIds: ev ? [ev.id] : [] });
  }
  await writeStore(s, { by: role, action: "Control score", target: `${controlId}|${systemId}`, detail: `${before ?? "untested"} → ${next.score}${ev ? `; evidence ${ev.id} tier ${ev.tier}` : ""}` });
  done(custom || `${back}?saved=1`);
}

// ---- Open questions ----

const OQ_KINDS = ["legal_interpretation", "factual", "client_decision"] as const;

function knownLinks(s: Store): Set<string> {
  const reg = s.engagement.register;
  const lib = getLibrary(s.engagement.libraryVersion);
  return new Set<string>([
    "ENTITY",
    ...reg.activities.map((x) => x.id), ...reg.flows.map((x) => x.id), ...reg.systems.map((x) => x.id),
    ...reg.counterparties.map((x) => x.id), ...lib.obligations.keys(), ...lib.controls.keys(), ...lib.sectorRules.keys(),
  ]);
}

export async function addQuestion(fd: FormData) {
  const role = await writer();
  const s = await readStore();
  const question = str(fd, "question");
  const assumption = str(fd, "assumption");
  const kind = str(fd, "kind") as OpenQuestion["kind"];
  const links = csv(fd, "links").map((l) => l.toUpperCase());
  const back = `/questions${links.length ? `?link=${encodeURIComponent(links.join(","))}` : ""}`;
  if (!question || !assumption) fail(back, "A question and the assumption used meanwhile are both required. The assumption is what scoring relies on until this is resolved.");
  if (!OQ_KINDS.includes(kind)) fail(back, "Choose the type of question");
  const known = knownLinks(s);
  // A gap key (OB-07|ENTITY) is valid when both halves are known.
  const bad = links.filter((l) => !l.split("|").every((part) => known.has(part)));
  if (bad.length) fail(back, `Unknown record or requirement: ${bad.join(", ")}. Use IDs such as PA-001, SYS-002, OB-13, DP-T09 or OB-07|ENTITY.`);
  const q: OpenQuestion = {
    id: nextId("OQ-", (s.engagement.openQuestions ?? []).map((x) => x.id)),
    question, kind, links, assumption, owner: str(fd, "owner") || role,
    status: "open", raisedBy: role, raisedOn: new Date().toISOString().slice(0, 10),
  };
  s.engagement.openQuestions = [...(s.engagement.openQuestions ?? []), q];
  await writeStore(s, { by: role, action: "Raised question", target: q.id, detail: `${kind.replace("_", " ")}: ${question} (assumes: ${assumption}; links ${links.join(", ") || "none"})` });
  done(`/questions#${q.id}`);
}

export async function resolveQuestion(fd: FormData) {
  const role = await writer();
  const s = await readStore();
  const q = (s.engagement.openQuestions ?? []).find((x) => x.id === str(fd, "id"));
  if (!q) fail("/questions", "Question not found");
  const resolution = str(fd, "resolution");
  if (!resolution) fail(`/questions#${q.id}`, "Record how the question was resolved");
  if (q.kind === "legal_interpretation" && role !== "partner")
    fail(`/questions#${q.id}`, "Legal interpretation questions are resolved by the engagement partner (A.2: the partner signs off the register).");
  q.status = "resolved";
  q.resolution = resolution;
  q.resolvedOn = new Date().toISOString().slice(0, 10);
  await writeStore(s, { by: role, action: "Resolved question", target: q.id, detail: `${resolution}. Re-score linked gaps: ${q.links.join(", ") || "none"}` });
  done(`/questions#${q.id}`);
}

export async function editQuestion(fd: FormData) {
  const role = await writer();
  const s = await readStore();
  const q = (s.engagement.openQuestions ?? []).find((x) => x.id === str(fd, "id"));
  if (!q) fail("/questions", "Question not found");
  if (q.status !== "open") fail(`/questions#${q.id}`, "Reopen the question before editing it.");
  const next = {
    question: str(fd, "question"), kind: str(fd, "kind") as OpenQuestion["kind"],
    links: csv(fd, "links").map((l) => l.toUpperCase()), assumption: str(fd, "assumption"), owner: str(fd, "owner") || q.owner,
  };
  if (!next.question || !next.assumption) fail(`/questions#${q.id}`, "A question and the assumption used meanwhile are both required.");
  if (!OQ_KINDS.includes(next.kind)) fail(`/questions#${q.id}`, "Choose the type of question");
  const known = knownLinks(s);
  const bad = next.links.filter((l) => !l.split("|").every((part) => known.has(part)));
  if (bad.length) fail(`/questions#${q.id}`, `Unknown record or requirement: ${bad.join(", ")}`);
  const before = { question: q.question, kind: q.kind, links: q.links, assumption: q.assumption, owner: q.owner };
  Object.assign(q, next);
  await writeStore(s, { by: role, action: "Edited question", target: q.id, detail: diff(before, next) });
  done(`/questions#${q.id}`);
}

export async function reopenQuestion(fd: FormData) {
  const role = await writer();
  const s = await readStore();
  const q = (s.engagement.openQuestions ?? []).find((x) => x.id === str(fd, "id"));
  if (!q) fail("/questions", "Question not found");
  q.status = "open";
  await writeStore(s, { by: role, action: "Reopened question", target: q.id, detail: q.resolution ? `Previous resolution: ${q.resolution}` : undefined });
  done(`/questions#${q.id}`);
}

// ---- Sector rules ----

export async function recordSectorResult(fd: FormData) {
  const role = await writer();
  const ruleId = str(fd, "ruleId");
  const subject = str(fd, "subject");
  const back = str(fd, "back") || `/sector/${ruleId}#${subject}`;
  const s = await readStore();
  const rule = getLibrary(s.engagement.libraryVersion).sectorRules.get(ruleId);
  if (!rule) fail("/sector", `Unknown sector rule ${ruleId}`);
  if (role === "client_lead") fail(back, "Client leads confirm facts; they do not record test results (K.2)");
  if (rule.tested_at === "system" && role !== "technical_reviewer")
    fail(back, "Rules tested per system are recorded by the technical reviewer, as with technical controls (E.1).");
  const status = str(fd, "status") as ObligationResult["status"];
  const naReason = str(fd, "naReason");
  if (status === "not_applicable" && !naReason)
    fail(back, "Say why the rule does not apply here. Ruling a subject out is recorded and shown in the register.");
  const ev = status === "not_applicable" ? undefined : await makeEvidence(s, fd, ruleId, role, back);
  const existing = s.engagement.obligationResults.find((r) => r.obligationId === ruleId && r.activityId === subject);
  const before = existing?.status;
  if (existing) {
    existing.status = status;
    existing.naReason = status === "not_applicable" ? naReason : undefined;
    existing.note = str(fd, "note") || undefined;
    if (ev) existing.evidenceIds.push(ev.id);
    existing.recordedBy = role;
  } else {
    s.engagement.obligationResults.push({
      obligationId: ruleId, activityId: subject, status, naReason: status === "not_applicable" ? naReason : undefined,
      note: str(fd, "note") || undefined, evidenceIds: ev ? [ev.id] : [], recordedBy: role, libraryVersion: s.engagement.libraryVersion,
    });
  }
  await writeStore(s, {
    by: role, action: status === "not_applicable" ? "Ruled out" : "Sector result", target: `${ruleId}|${subject}`,
    detail: status === "not_applicable" ? `Not applicable: ${naReason}` : `${before ?? "untested"} → ${status}${ev ? `; evidence ${ev.id} tier ${ev.tier}` : ""}`,
  });
  done(back);
}

// Moves the open engagement to the current library. Results carry over; new rules and questions appear untested.
export async function upgradeLibrary() {
  const role = await writer();
  if (role !== "partner") fail("/engagements", "Only the partner can move an engagement to a new library version (L.3).");
  const s = await readStore();
  const from = s.engagement.libraryVersion;
  if (from === CURRENT_LIBRARY) fail("/engagements", `Already on library v${CURRENT_LIBRARY}`);
  getLibrary(CURRENT_LIBRARY); // refuse early if the new library is invalid
  s.engagement.libraryVersion = CURRENT_LIBRARY;
  const results = [...s.engagement.obligationResults, ...s.engagement.controlResults];
  results.forEach((r) => { r.libraryVersion = CURRENT_LIBRARY; });
  await writeStore(s, { by: role, action: "Library upgraded", target: "engagement", detail: `v${from} → v${CURRENT_LIBRARY}; ${results.length} result(s) carried over. Re-run scoping to answer the new questions.` });
  done("/scoping");
}

// ---- Client profile ----

const PROFILE_FIELDS = ["legalName", "cin", "registeredAddress", "sector", "dpoName", "dpoEmail", "clientLead", "partner", "startDate", "targetDate", "notes"] as const;

export async function saveProfile(fd: FormData) {
  const role = await writer();
  if (role === "client_lead") fail("/profile", "The engagement team maintains the client profile; client leads confirm facts (K.2).");
  const s = await readStore();
  const client = str(fd, "client");
  if (!client) fail("/profile", "A display name is required");
  const email = str(fd, "dpoEmail");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("/profile", "The DPO email address doesn't look right");
  const before = { client: s.engagement.client, ...(s.engagement.profile ?? {}) };
  const profile: ClientProfile = {};
  for (const k of PROFILE_FIELDS) { const v = str(fd, k); if (v) profile[k] = v; }
  s.engagement.client = client;
  s.engagement.profile = profile;
  await writeStore(s, { by: role, action: "Edited", target: "client profile", detail: diff(before, { client, ...profile }) });
  done("/profile?saved=1");
}

// ---- Archive, restore, delete ----

async function firstActiveOtherThan(id: string): Promise<string> {
  return listEngagements().find((x) => !x.archived && x.engagement.id !== id)?.engagement.id ?? DEMO_ID;
}

// Roles the current person holds on a given engagement (not necessarily the open one).
async function rolesOn(id: string): Promise<{ roles: Role[]; admin: boolean }> {
  const p = await currentPerson();
  return { roles: memberOf(readEngagement(id).engagement, p.id)?.roles ?? [], admin: p.isAdmin };
}

export async function archiveEngagement(fd: FormData) {
  const id = str(fd, "id");
  const { roles, admin } = await rolesOn(id);
  const role: Role = roles.includes("partner") ? "partner" : "engagement_manager";
  if (!admin && !roles.includes("partner") && !roles.includes("engagement_manager")) fail("/engagements", "Only an admin, or the engagement's partner or engagement manager, can archive it.");
  const s = readEngagement(id);
  s.archived = true;
  await writeStore(s, { by: role, action: "Archived", target: "engagement" });
  if ((await currentEngagementId()) === id) (await cookies()).set("eng", await firstActiveOtherThan(id));
  done("/engagements");
}

export async function restoreEngagement(fd: FormData) {
  const id = str(fd, "id");
  const { roles, admin } = await rolesOn(id);
  const role: Role = roles.includes("partner") ? "partner" : "engagement_manager";
  if (!admin && !roles.includes("partner") && !roles.includes("engagement_manager")) fail("/engagements", "Only an admin, or the engagement's partner or engagement manager, can restore it.");
  const s = readEngagement(id);
  s.archived = false;
  await writeStore(s, { by: role, action: "Restored", target: "engagement" });
  done("/engagements");
}

export async function deleteEngagement(fd: FormData) {
  const id = str(fd, "id");
  const { roles, admin } = await rolesOn(id);
  if (!admin && !roles.includes("partner")) fail("/engagements", "Only an admin or the engagement's partner can delete it.");
  if (id === DEMO_ID) fail("/engagements", "The demo can't be deleted; use Reset demo data, or archive it to hide it.");
  if (str(fd, "confirm") !== "yes") fail("/engagements", "Tick the box to confirm the delete.");
  if (!readEngagement(id).archived) fail("/engagements", "Archive the engagement before deleting it.");
  removeEngagementFile(id);
  if ((await currentEngagementId()) === id) (await cookies()).set("eng", await firstActiveOtherThan(id));
  done("/engagements?deleted=1");
}

// ---- Evidence removal ----

// Takes a recorded result back to untested, with its evidence, finding and escalators. Logged with what it was.
export async function clearResult(fd: FormData) {
  const role = await writer();
  const kind = str(fd, "kind"), id = str(fd, "id"), subject = str(fd, "subject");
  const back = str(fd, "back") || "/";
  if (role === "client_lead") fail(back, "Client leads confirm facts; they do not record or clear test results (K.2).");
  const s = await readStore();
  const e = s.engagement;
  const lib = getLibrary(e.libraryVersion);
  const technical = kind === "control" || lib.sectorRules.get(id)?.tested_at === "system";
  if (technical && role !== "technical_reviewer") fail(back, "Technical results are cleared by the technical reviewer (E.1).");
  let was: string, evIds: string[];
  if (kind === "control") {
    const r = e.controlResults.find((x) => x.controlId === id && x.systemId === subject);
    if (!r) fail(back, "Nothing recorded here to clear");
    was = `score ${r.score}`; evIds = r.evidenceIds;
    e.controlResults = e.controlResults.filter((x) => x !== r);
  } else {
    const r = e.obligationResults.find((x) => x.obligationId === id && x.activityId === subject);
    if (!r) fail(back, "Nothing recorded here to clear");
    was = r.status; evIds = r.evidenceIds;
    e.obligationResults = e.obligationResults.filter((x) => x !== r);
  }
  const stillUsed = new Set([...e.obligationResults, ...e.controlResults].flatMap((r) => r.evidenceIds));
  for (const x of e.evidence) if (evIds.includes(x.id) && !stillUsed.has(x.id) && x.file) setAside(e.id, x.file);
  e.evidence = e.evidence.filter((x) => !evIds.includes(x.id) || stillUsed.has(x.id));
  e.escalators = e.escalators.filter((x) => x.gapKey !== `${id}|${subject}`);
  await writeStore(s, { by: role, action: "Cleared result", target: `${id}|${subject}`, detail: `was ${was}${evIds.length ? `; evidence ${evIds.join(", ")} removed` : ""}. Back to untested.` });
  done(back);
}

export async function removeEvidence(fd: FormData) {
  const role = await writer();
  const evId = str(fd, "evId");
  const back = str(fd, "back") || "/";
  const s = await readStore();
  const ev = s.engagement.evidence.find((x) => x.id === evId);
  if (!ev) fail(back, "Evidence not found");
  if (role === "client_lead") fail(back, "Client leads produce evidence; the engagement team decides what it shows (K.2).");
  const lib = getLibrary(s.engagement.libraryVersion);
  const technical = ev.requirementRef.startsWith("DP-T") || lib.sectorRules.get(ev.requirementRef)?.tested_at === "system";
  if (technical && role !== "technical_reviewer") fail(back, "Evidence for technical tests is managed by the technical reviewer (E.1).");
  const holders = [...s.engagement.obligationResults, ...s.engagement.controlResults].filter((r) => r.evidenceIds.includes(evId));
  holders.forEach((r) => { r.evidenceIds = r.evidenceIds.filter((x) => x !== evId); });
  s.engagement.evidence = s.engagement.evidence.filter((x) => x.id !== evId);
  if (ev.file) setAside(s.engagement.id, ev.file);
  const where = holders.map((r) => "controlId" in r ? `${r.controlId}|${r.systemId}` : `${r.obligationId}|${r.activityId}`).join(", ");
  await writeStore(s, { by: role, action: "Removed evidence", target: evId, detail: `tier ${ev.tier}, ${ev.location}; was supporting ${where || "nothing"}. Scores re-checked against the evidence left.` });
  done(back);
}

// ---- Impact escalators (Part I.2), set from the gap register ----

const SETTABLE: Escalator[] = ["channel_wide_failure", "unauthorised_exposure"];

export async function setEscalator(fd: FormData) {
  const role = await writer();
  const gapKey = str(fd, "gapKey");
  const escalator = str(fd, "escalator") as Escalator;
  const on = str(fd, "on") === "1";
  const reason = str(fd, "reason");
  const back = `/workshop#${gapKey}`;
  if (role === "client_lead") fail(back, "Escalators are set by the engagement team at the scoring workshop.");
  if (!SETTABLE.includes(escalator)) fail(back, "Unknown escalator");
  if (on && !reason) fail(back, "Give the reason for the escalator: what makes the impact worse than the base score shows.");
  const s = await readStore();
  const w = s.engagement.workshop;
  if (w && role !== "partner") fail(back, `The workshop was signed off by ${w.signedOffBy}. Only the partner can change escalators now.`);
  const person = await currentPerson();
  const list = s.engagement.escalators;
  const existing = list.find((x) => x.gapKey === gapKey && x.escalator === escalator);
  if (on) {
    if (existing) Object.assign(existing, { reason, who: person.name, setBy: role, setOn: today() });
    else list.push({ gapKey, escalator, setBy: role, who: person.name, reason, setOn: today() });
  } else s.engagement.escalators = list.filter((x) => x !== existing);
  if (w) w.changedSince = true;
  await writeStore(s, { by: role, action: on ? "Escalator set" : "Escalator cleared", target: gapKey, detail: `${escalator.replace(/_/g, " ")}${on ? `: ${reason}` : ""}${w ? " (after sign-off)" : ""}` });
  done(back);
}

export async function setIncludeUnverified(fd: FormData) {
  const role = await writer();
  const back = str(fd, "back") || "/sector";
  if (role !== "partner" && role !== "engagement_manager") fail(back, "The partner or engagement manager decides whether unverified rules are tested.");
  const s = await readStore();
  const on = str(fd, "on") === "1";
  s.engagement.includeUnverified = on || undefined;
  await writeStore(s, { by: role, action: on ? "Unverified rules included" : "Unverified rules hidden", target: "sector rules", detail: on ? "Rules with no verification date are now tested" : "Rules with no verification date are left out" });
  done(back);
}

export async function signOffWorkshop() {
  const role = await writer();
  if (role !== "partner") fail("/workshop", "The partner signs off the scoring workshop (I.2).");
  const s = await readStore();
  const person = await currentPerson();
  s.engagement.workshop = { signedOffBy: person.name, signedOffOn: today() };
  await writeStore(s, { by: role, action: "Workshop signed off", target: "scoring workshop", detail: `${s.engagement.escalators.length} escalator(s) agreed` });
  done("/workshop");
}

const today = () => new Date().toISOString().slice(0, 10);

// ---- Team (admins) ----

async function requireAdmin(back = "/team") {
  const p = await currentPerson();
  if (!p.isAdmin) fail(back, "Only an admin can manage the team.");
  return p;
}

export async function addPerson(fd: FormData) {
  await requireAdmin();
  const name = str(fd, "name");
  if (!name) fail("/team", "A name is required");
  const team = readTeam();
  if (team.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("/team", `${name} is already on the team`);
  const email = str(fd, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("/team", "That email address doesn't look right");
  team.push({ id: nextId("P-", team.map((p) => p.id)), name, email: email || undefined, isAdmin: str(fd, "isAdmin") === "on", active: true });
  writeTeam(team);
  done("/team");
}

export async function updatePerson(fd: FormData) {
  const me = await requireAdmin();
  const team = readTeam();
  const p = team.find((x) => x.id === str(fd, "id"));
  if (!p) fail("/team", "Person not found");
  const name = str(fd, "name");
  if (!name) fail("/team", "A name is required");
  const next = { ...p, name, email: str(fd, "email") || undefined, isAdmin: str(fd, "isAdmin") === "on", active: str(fd, "active") === "on" };
  const adminsLeft = team.filter((x) => (x.id === p.id ? next : x)).filter((x) => x.isAdmin && x.active).length;
  if (adminsLeft === 0) fail("/team", "There must be at least one active admin.");
  if (p.id === me.id && !next.active) fail("/team", "You can't deactivate yourself.");
  Object.assign(p, next);
  writeTeam(team);
  done(`/team#${p.id}`);
}

// ---- Engagement team (admin, or a partner on the engagement) ----

async function requireTeamManager(back = "/profile#team") {
  const a = await currentActor();
  if (!a.person.isAdmin && !a.roles.includes("partner")) fail(back, "Only an admin or this engagement's partner can change its team.");
  return a;
}

export async function addMember(fd: FormData) {
  const a = await requireTeamManager();
  const personId = str(fd, "personId");
  const role = str(fd, "role") as Role;
  const person = readTeam().find((p) => p.id === personId && p.active);
  if (!person) fail("/profile#team", "Choose someone from the team");
  if (!ROLES.includes(role)) fail("/profile#team", "Choose a role");
  const s = await readStore();
  const members = (s.engagement.members ??= []);
  const m = memberOf(s.engagement, personId);
  if (m?.roles.includes(role)) fail("/profile#team", `${person.name} already has that role here`);
  if (m) m.roles.push(role); else members.push({ personId, roles: [role] });
  await writeStore(s, { by: a.role, action: "Team", target: "engagement team", detail: `${person.name} added as ${ROLE_LABEL[role].toLowerCase()}` });
  done("/profile#team");
}

export async function removeMemberRole(fd: FormData) {
  const a = await requireTeamManager();
  const personId = str(fd, "personId");
  const role = str(fd, "role") as Role;
  const s = await readStore();
  const m = memberOf(s.engagement, personId);
  if (!m) fail("/profile#team", "Not on this engagement");
  const partners = (s.engagement.members ?? []).filter((x) => x.roles.includes("partner")).length;
  if (role === "partner" && partners === 1 && m.roles.includes("partner")) fail("/profile#team", "An engagement needs at least one partner. Add another partner first.");
  m.roles = m.roles.filter((r) => r !== role);
  if (m.roles.length === 0) s.engagement.members = (s.engagement.members ?? []).filter((x) => x.personId !== personId);
  const name = readTeam().find((p) => p.id === personId)?.name ?? personId;
  await writeStore(s, { by: a.role, action: "Team", target: "engagement team", detail: `${name} no longer ${ROLE_LABEL[role].toLowerCase()}` });
  done("/profile#team");
}

// ---- Clear all data (admins) ----

export async function clearAll(fd: FormData) {
  const me = await requireAdmin("/team#danger");
  if (str(fd, "confirm") !== "CLEAR ALL DATA") fail("/team#danger", 'Type CLEAR ALL DATA, in capitals, to confirm.');
  const resetTeam = str(fd, "resetTeam") === "on";
  const where = clearAllData(resetTeam);
  const jar = await cookies();
  jar.delete("eng");
  jar.delete("role");
  if (resetTeam) jar.delete("person");
  revalidatePath("/", "layout");
  redirect(`/team?cleared=${encodeURIComponent(where)}&by=${encodeURIComponent(me.name)}${resetTeam ? "&team=1" : ""}`);
}
