import { loadView } from "../../lib/view";
import { activityFacts } from "../../src/register";
import { UNASSIGNED, type Flow, type Register } from "../../src/types";
import { ActivityForm, CounterpartyForm, SystemForm } from "./forms";
import { basisLabel } from "../../src/bases";
import { describeRetention, retentionRecorded } from "../../src/retention";
import { businessLabel } from "../../src/business";
import { flowTypeLabel } from "../../src/labels";
import { FlowCheck, RowActions } from "../components/RowActions";

const VIEWS = [["activities", "By activity"], ["flows", "All flows"], ["systems", "Systems"], ["counterparties", "Counterparties"]] as const;
const edit = (kind: string, id: string) => <a href={`/register/${kind}/${id}`}>{id}</a>;

function FlowsTable({ flows, reg, back, showActivity }: { flows: Flow[]; reg: Register; back: string; showActivity?: boolean }) {
  const cpName = (id?: string) => reg.counterparties.find((c) => c.id === id)?.name;
  return (
    <div className="tablewrap"><table>
      <thead><tr><th>ID</th><th>Name of flow</th><th>Type</th>{showActivity && <th>Activity</th>}<th>From → to</th><th>Contract</th><th>Data</th><th>Children</th><th>Volume</th><th>Systems</th><th>Checked against records?</th><th></th></tr></thead>
      <tbody>{flows.map((f) => (
        <tr key={f.id}>
          <td>{edit("flow", f.id)}</td><td>{f.name ?? <span className="muted">unnamed</span>}</td><td className="small">{flowTypeLabel(f.type)}</td>
          {showActivity && <td>{f.activityId === UNASSIGNED ? <span className="band-High">not decided</span> : f.activityId}</td>}
          <td>{f.source === "data_principal" ? "the person" : cpName(f.source) ?? f.source} → {f.destination === "data_principal" ? "the person" : cpName(f.destination) ?? f.destination}</td>
          <td>{f.type === "3a" ? (f.contractRef && f.contractRef !== "none" ? f.contractRef : <span className="band-High">none</span>) : ""}</td>
          <td>{f.dataCategories.join(", ")}</td><td>{f.children}</td><td>{f.volume}</td><td>{f.systems.join(", ")}</td>
          <td><FlowCheck flow={f} back={back} /></td>
          <td><RowActions kind="flow" id={f.id} back={back} /></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string; view?: string }> }) {
  const sp = await searchParams;
  const view = VIEWS.some(([v]) => v === sp.view) ? sp.view! : "activities";
  const { e, gate } = await loadView();
  const reg = e.register;
  const cpName = (id?: string) => reg.counterparties.find((c) => c.id === id)?.name;
  const unassigned = reg.flows.filter((f) => f.activityId === UNASSIGNED || !reg.activities.some((a) => a.id === f.activityId));

  return (
    <>
      <h1>Data Flow Register (Part D)</h1>
      <p className="lead">
        Each processing activity is one purpose; its flows show where that data comes from, goes and sits.
        New and edited flows start as "not yet checked"; each must be checked against the client's own records before testing starts.
        {" "}Ready for testing: <strong>{gate.open ? "yes" : `not yet (${gate.blockers.length} to resolve)`}</strong>.
        {" "}<a href="/guide#register">Key to flow types and validation</a>
      </p>
      {sp.error && <div className="notice error">{sp.error}</div>}

      <nav className="tabs">{VIEWS.map(([v, label]) => (
        <a key={v} href={`/register?view=${v}`} className={view === v ? "on" : ""}>
          {label} <span className="muted">{v === "activities" ? reg.activities.length : v === "flows" ? reg.flows.length : v === "systems" ? reg.systems.length : reg.counterparties.length}</span>
        </a>
      ))}</nav>

      {view === "activities" && <>
        {reg.activities.length === 0 && unassigned.length === 0 && <div className="empty">No activities yet. Add one below, or <a href={`/register/new-flow?activity=${UNASSIGNED}`}>record a flow first</a> and group it later.</div>}
        {reg.activities.map((a) => {
          const facts = activityFacts(reg, a.id);
          return (
            <section key={a.id} id={a.id} className="panel activity">
              <div className="activity-head">
                <div>
                  <h2>{edit("activity", a.id)} {a.name}</h2>
                  <div className="small muted">
                    Lawful basis <strong className={a.lawfulBasis === "unknown" ? "band-High" : ""}>{basisLabel(a.lawfulBasis)}</strong>
                    {" "}· Data principals {a.dataPrincipalCategories.join(", ") || "—"} · Owner {a.owner || "—"}
                  </div>
                  <div className="small muted">
                    From its flows: data {facts.dataCategories.join(", ") || "—"} · silos {facts.silos.join(", ") || "—"} · systems {facts.systems.join(", ") || "—"}
                  </div>
                  <div className="small muted">
                    {a.businessActivities?.length ? <>Involves {a.businessActivities.map(businessLabel).join(", ").toLowerCase()} · </> : null}Retention <strong className={retentionRecorded(a.retention) ? "" : "band-High"}>{describeRetention(a.retention)}</strong>
                  </div>
                </div>
                <div className="head-actions">
                  <RowActions kind="activity" id={a.id} back="/register" />
                  <a className="button" href={`/register/new-flow?activity=${a.id}`}>Add flow</a>
                </div>
              </div>
              {facts.flows.length
                ? <FlowsTable flows={facts.flows} reg={reg} back={`/register#${a.id}`} />
                : <p className="small band-High" style={{ margin: "8px 0 0" }}>No flows yet. An activity with no flows or systems is a C.3 red flag.</p>}
            </section>
          );
        })}
        {unassigned.length > 0 && (
          <section id={UNASSIGNED} className="panel activity unassigned">
            <div className="activity-head">
              <div>
                <h2>Not yet assigned to an activity</h2>
                <div className="small">These flows block Phase 3 until each is assigned (C.3). Open a flow to choose its activity.</div>
              </div>
              <a className="button" href={`/register/new-flow?activity=${UNASSIGNED}`}>Add flow</a>
            </div>
            <FlowsTable flows={unassigned} reg={reg} back={`/register#${UNASSIGNED}`} />
          </section>
        )}
        {unassigned.length === 0 && reg.activities.length > 0 && <p className="small"><a href={`/register/new-flow?activity=${UNASSIGNED}`}>Record a flow without an activity</a> (for interviews where the purpose isn't settled yet).</p>}
        <h2>Add a processing activity</h2>
        <ActivityForm />
      </>}

      {view === "flows" && <>
        <p className="small muted">Every flow in one list, for reconciliation against the system inventory, vendor payments, live forms and contracts (C.4).</p>
        {reg.flows.length ? <FlowsTable flows={reg.flows} reg={reg} back="/register?view=flows" showActivity /> : <div className="empty">No flows yet.</div>}
        <p className="small"><a href={`/register/new-flow?activity=${UNASSIGNED}`}>Add a flow</a></p>
      </>}

      {view === "systems" && <>
        {reg.systems.length === 0 ? <div className="empty">No systems yet.</div> : (
          <div className="tablewrap"><table>
            <thead><tr><th>ID</th><th>System</th><th>Owner</th><th>Regions (primary / backup / replicas)</th><th>Vendor</th><th>Data it holds</th><th className="num">Flows</th><th></th></tr></thead>
            <tbody>{reg.systems.map((s) => (
              <tr key={s.id}><td>{edit("system", s.id)}</td><td>{s.name}</td><td>{s.owner}</td>
                <td>{s.hostingRegion ?? "—"} / {s.backupRegion ?? "—"} / {s.replicaRegions?.length ? s.replicaRegions.join(", ") : "—"}</td>
                <td>{cpName(s.vendorCounterpartyId) ?? "—"}</td>
                <td>{s.dataClassification?.length ? s.dataClassification.join(", ") : <span className="band-High">not confirmed</span>}</td>
                <td className="num">{reg.flows.filter((f) => f.systems.includes(s.id)).length}</td>
                <td><RowActions kind="system" id={s.id} back="/register?view=systems" /></td></tr>
            ))}</tbody>
          </table></div>
        )}
        <h2>Add a system</h2>
        <SystemForm reg={reg} />
      </>}

      {view === "counterparties" && <>
        {reg.counterparties.length === 0 ? <div className="empty">No counterparties yet. Add vendors, other fiduciaries, authorities and group entities so flows and systems can point to them.</div> : (
          <div className="tablewrap"><table>
            <thead><tr><th>ID</th><th>Name</th><th>Role</th><th>Country</th><th className="num">Flows</th><th></th></tr></thead>
            <tbody>{reg.counterparties.map((c) => (
              <tr key={c.id}><td>{edit("counterparty", c.id)}</td><td>{c.name}</td><td>{c.role.replace("_", " ")}</td><td>{c.country ?? "—"}</td>
                <td className="num">{reg.flows.filter((f) => f.counterpartyId === c.id).length}</td>
                <td><RowActions kind="counterparty" id={c.id} back="/register?view=counterparties" /></td></tr>
            ))}</tbody>
          </table></div>
        )}
        <h2>Add a counterparty</h2>
        <CounterpartyForm />
      </>}
    </>
  );
}
