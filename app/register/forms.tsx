import {
  upsertActivity, upsertCounterparty, upsertFlow, upsertSystem,
} from "../../lib/actions";
import type { Counterparty, Flow, ProcessingActivity, Register, System } from "../../src/types";
import { UNASSIGNED } from "../../src/types";
import { basisLabel } from "../../src/bases";
import { DELETION_LABEL } from "../../src/retention";
import { BUSINESS_ACTIVITIES } from "../../src/business";
import { FLOW_TYPE_LABEL, flowTypeLabel } from "../../src/labels";
import type { FlowType } from "../../src/types";

export const CATS = ["identity", "contact", "financial", "health", "location", "biometric", "behavioural", "government_id", "device_permissions", "other"];
const TYPES = (Object.keys(FLOW_TYPE_LABEL) as FlowType[]).map((t) => [t, flowTypeLabel(t)] as const);
const UNITS = ["days", "months", "years"];
const DELETION = Object.entries(DELETION_LABEL);
const BASES = ["consent", "s7(a)", "s7(b)", "s7(c)", "s7(d)", "s7(e)", "s7(f)", "s7(g)", "s7(h)", "s7(i)", "unknown"];
const CP_ROLES = ["processor", "data_fiduciary", "government", "consent_manager", "intra_group"];

function Cats({ selected = [] }: { selected?: string[] }) {
  return (
    <div className="checks">
      {CATS.map((c) => <label key={c}><input type="checkbox" name="dataCategories" value={c} defaultChecked={selected.includes(c)} /> {c.replace("_", " ")}</label>)}
    </div>
  );
}

export function ActivityForm({ rec }: { rec?: ProcessingActivity }) {
  const r = rec?.retention;
  return (
    <form action={upsertActivity} className="panel">
      {rec && <input type="hidden" name="id" value={rec.id} />}
      <div className="form-row"><label>Name and purpose</label><input name="name" required size={40} defaultValue={rec?.name} /></div>
      <div className="form-row"><label>Lawful basis</label>
        <select name="lawfulBasis" defaultValue={rec?.lawfulBasis ?? "unknown"}>{BASES.map((b) => <option key={b} value={b}>{basisLabel(b)}</option>)}</select></div>
      <div className="form-row"><label>Data principals</label>
        <input name="principals" placeholder="customers, employees, children, b2b_contacts" size={40} defaultValue={rec?.dataPrincipalCategories.join(", ")} /></div>
      <div className="form-row"><label>Owner</label><input name="owner" defaultValue={rec?.owner} /></div>
      <p className="muted small">Data categories, silos and systems come from this activity's flows, so they are recorded once.</p>

      <div className="form-row"><label>What it involves</label>
        <div>
          <div className="checks">{BUSINESS_ACTIVITIES.map((b) => (
            <label key={b.code}><input type="checkbox" name="business" value={b.code} defaultChecked={rec?.businessActivities?.includes(b.code)} /> {b.label}</label>
          ))}</div>
          <div className="muted small">Tick what this activity does. Sector rules for that business (digital lending rules, Aadhaar rules, SMS rules) then reach this activity and not the others.</div>
        </div></div>

      <h3 style={{ marginBottom: 4 }}>Retention</h3>
      <p className="muted small" style={{ marginTop: 0 }}>How long this activity keeps its data and what happens then (s. 8(7), OB-08). Recorded once here for all its flows; record a flow separately only where a copy is kept differently, e.g. backups.</p>
      <div className="form-row"><label>Kept for</label>
        <div><input name="retAmount" type="number" min={1} step={1} size={5} style={{ width: 80 }} defaultValue={r?.period?.amount} />{" "}
          <select name="retUnit" defaultValue={r?.period?.unit ?? "years"}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
          <label className="small" style={{ marginLeft: 12 }}><input type="checkbox" name="retUntilPurpose" defaultChecked={!!r?.untilPurposeEnds} /> No fixed period: kept while the purpose lasts</label></div></div>
      <div className="form-row"><label>From / until</label>
        <input name="retTrigger" size={40} placeholder="What starts the clock, e.g. end of employment; or what ends the purpose" defaultValue={r?.trigger} /></div>
      <div className="form-row"><label>A law requires longer</label>
        <div><input name="retLaw" size={30} placeholder="Which law, e.g. PMLA s. 12; blank if none" defaultValue={r?.legalHold?.law} />{" "}
          <input name="retLawAmount" type="number" min={1} step={1} style={{ width: 80 }} defaultValue={r?.legalHold?.period?.amount} />{" "}
          <select name="retLawUnit" defaultValue={r?.legalHold?.period?.unit ?? "years"}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div></div>
      <div className="form-row"><label>Then</label>
        <select name="retDeletion" defaultValue={r?.deletionMethod ?? ""}><option value="">not recorded</option>{DELETION.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div className="form-row"><label>Retention note</label><textarea name="retNote" rows={2} cols={50} defaultValue={r?.note} /></div>
      <button type="submit">{rec ? "Save changes" : "Add activity"}</button>
    </form>
  );
}

export function FlowForm({ rec, reg, silos, activityId }: { rec?: Flow; reg: Register; silos?: string[]; activityId?: string }) {
  const siloOptions = [...new Set([...(silos ?? []), ...(rec ? [rec.silo] : [])])];
  return (
    <form action={upsertFlow} className="panel">
      {rec && <input type="hidden" name="id" value={rec.id} />}
      {rec && <p className="muted small" style={{ marginTop: 0 }}>Saving changes resets this flow to silo-reported, so it must be reconciled again before Phase 3.</p>}
      <div className="form-row"><label>Name of flow</label>
        <div><input name="name" required size={44} defaultValue={rec?.name} placeholder="What it is, e.g. Bank details for salary" />
          <div className="muted small">If the same data moves for different reasons, record a separate flow for each, linked to its own processing activity.</div></div></div>
      <div className="form-row"><label>Silo</label>
        {siloOptions.length
          ? <select name="silo" required defaultValue={rec?.silo}>{siloOptions.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
          : <input name="silo" placeholder="e.g. Marketing" required defaultValue={rec?.silo} />}
      </div>
      <div className="form-row"><label>Flow type</label>
        <div><select name="type" required defaultValue={rec?.type}>{TYPES.filter(([v]) => v !== "5" || rec?.type === "5").map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {rec?.type === "5" && <div className="small band-High">Type 5 is retired: retention is now recorded on the processing activity. Record it there, then delete this flow.</div>}</div></div>
      <div className="form-row"><label>Processing activity</label>
        <div>
          <select name="activityId" required defaultValue={rec?.activityId ?? activityId ?? UNASSIGNED}>
            {reg.activities.map((a) => <option key={a.id} value={a.id}>{a.id} {a.name}</option>)}
            <option value={UNASSIGNED}>Not decided yet (assign before Phase 3)</option>
          </select>
          <div className="muted small">If the purpose isn't settled in the interview, leave it undecided and group it in Phase 2 (C.3).</div>
        </div></div>
      <div className="form-row"><label>Source</label><input name="source" size={30} placeholder="Defaults: data principal for type 1, else the silo" defaultValue={rec?.source} /></div>
      <div className="form-row"><label>Destination</label><input name="destination" size={30} placeholder="Defaults: the counterparty, else the silo" defaultValue={rec?.destination} /></div>
      <div className="form-row"><label>Counterparty</label>
        <select name="counterpartyId" defaultValue={rec?.counterpartyId ?? ""}><option value="">none (internal or data principal)</option>
          {reg.counterparties.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.role}, {c.country ?? "?"})</option>)}</select></div>
      <div className="form-row"><label>Contract reference</label>
        <input name="contractRef" placeholder="Agreement and clause; blank means none" size={40} defaultValue={rec?.contractRef === "none" ? "" : rec?.contractRef} /></div>
      <div className="form-row"><label>Data categories</label><Cats selected={rec?.dataCategories} /></div>
      <div className="form-row"><label>Children's data</label>
        <select name="children" required defaultValue={rec?.children ?? ""}>
          <option value="" disabled>Choose</option><option value="no">no</option><option value="yes">yes</option>
          <option value="unknown">unknown (raises a finding and applies the children's module)</option>
        </select></div>
      <div className="form-row"><label>Volume band</label>
        <select name="volume" defaultValue={rec?.volume ?? "<1k"}><option>{"<1k"}</option><option>1k-100k</option><option>100k-1M</option><option>{">1M"}</option></select></div>
      <div className="form-row"><label>Retention exception</label>
        <div><input name="retentionException" size={44} placeholder="Blank if this copy follows the activity's retention" defaultValue={rec?.retentionException} />
          <div className="muted small">Only where this copy is kept differently, e.g. "backups overwritten after 90 days", "vendor deletes 30 days after contract ends".</div></div></div>
      <div className="form-row"><label>Systems</label>
        {reg.systems.length
          ? <div className="checks">{reg.systems.map((s) => <label key={s.id}><input type="checkbox" name="systems" value={s.id} defaultChecked={rec?.systems.includes(s.id)} /> {s.name}</label>)}</div>
          : <span className="muted">No systems yet. A flow with no system is a C.3 red flag.</span>}</div>
      <button type="submit">{rec ? "Save changes" : "Add flow"}</button>
    </form>
  );
}

export function SystemForm({ rec, reg }: { rec?: System; reg: Register }) {
  return (
    <form action={upsertSystem} className="panel">
      {rec && <input type="hidden" name="id" value={rec.id} />}
      <div className="form-row"><label>System name</label><input name="name" required size={34} defaultValue={rec?.name} /></div>
      <div className="form-row"><label>Owner</label><input name="owner" defaultValue={rec?.owner} /></div>
      <div className="form-row"><label>Primary region</label><input name="hostingRegion" placeholder="ISO code, e.g. IN" size={6} defaultValue={rec?.hostingRegion} /></div>
      <div className="form-row"><label>Backup region</label><input name="backupRegion" placeholder="ISO code" size={6} defaultValue={rec?.backupRegion} /></div>
      <div className="form-row"><label>Replica regions</label><input name="replicaRegions" placeholder="e.g. IN, SG (blank if none)" size={20} defaultValue={rec?.replicaRegions?.join(", ")} /></div>
      <div className="form-row"><label>Vendor</label>
        <select name="vendor" defaultValue={rec?.vendorCounterpartyId ?? ""}><option value="">in-house</option>
          {reg.counterparties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <div className="form-row"><label>Data classification</label><Cats selected={rec?.dataClassification} /></div>
      <p className="muted small">Completed by the technical reviewer (D.3). A system without a classification blocks Phase 3.</p>
      <button type="submit">{rec ? "Save changes" : "Add system"}</button>
    </form>
  );
}

export function CounterpartyForm({ rec }: { rec?: Counterparty }) {
  return (
    <form action={upsertCounterparty} className="panel">
      {rec && <input type="hidden" name="id" value={rec.id} />}
      <div className="form-row"><label>Name</label><input name="name" required size={34} defaultValue={rec?.name} /></div>
      <div className="form-row"><label>Role</label>
        <select name="role" defaultValue={rec?.role ?? "processor"}>{CP_ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}</select></div>
      <div className="form-row"><label>Country</label><input name="country" placeholder="ISO code, e.g. IN, US" size={6} defaultValue={rec?.country} /></div>
      <p className="muted small">A country outside India makes flows to this counterparty cross-border (OB-13, DP-T14).</p>
      <button type="submit">{rec ? "Save changes" : "Add counterparty"}</button>
    </form>
  );
}
