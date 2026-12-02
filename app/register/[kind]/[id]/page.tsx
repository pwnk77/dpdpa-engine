import { notFound } from "next/navigation";
import { deleteActivity, deleteCounterparty, deleteFlow, deleteSystem } from "../../../../lib/actions";
import { readStore } from "../../../../lib/store";
import { ActivityForm, CounterpartyForm, FlowForm, SystemForm } from "../../forms";
import { activityFacts } from "../../../../src/register";

const TITLES: Record<string, string> = { activity: "Processing activity", flow: "Flow", system: "System", counterparty: "Counterparty" };
const DELETE = { activity: deleteActivity, flow: deleteFlow, system: deleteSystem, counterparty: deleteCounterparty };

export default async function EditRecord({ params, searchParams }: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { kind, id } = await params;
  const sp = await searchParams;
  const s = await readStore();
  const reg = s.engagement.register;
  const silos = s.scopingAnswers?.B15 as string[] | undefined;
  if (!(kind in TITLES)) notFound();

  let form;
  let impact = "";
  if (kind === "activity") {
    const rec = reg.activities.find((x) => x.id === id); if (!rec) notFound();
    const facts = activityFacts(reg, id);
    form = <>
      <div className="panel small" style={{ marginBottom: 12 }}>
        <strong>From its flows:</strong> data {facts.dataCategories.join(", ") || "—"} · silos {facts.silos.join(", ") || "—"} · systems {facts.systems.join(", ") || "—"}
        <div style={{ marginTop: 6 }}>Flows: {facts.flows.length ? facts.flows.map((f, i) => <span key={f.id}>{i > 0 && ", "}<a href={`/register/flow/${f.id}`}>{f.id}</a>{f.name ? ` ${f.name}` : ""}</span>) : "none"} · <a href={`/register/new-flow?activity=${id}`}>Add flow</a></div>
      </div>
      <ActivityForm rec={rec} />
    </>;
    const n = s.engagement.obligationResults.filter((r) => r.activityId === id).length;
    impact = n ? `Its ${n} obligation result(s) will be removed with it.` : "";
  } else if (kind === "flow") {
    const rec = reg.flows.find((x) => x.id === id); if (!rec) notFound();
    form = <FlowForm rec={rec} reg={reg} silos={silos} />;
  } else if (kind === "system") {
    const rec = reg.systems.find((x) => x.id === id); if (!rec) notFound();
    form = <SystemForm rec={rec} reg={reg} />;
    const n = s.engagement.controlResults.filter((r) => r.systemId === id).length;
    impact = n ? `Its ${n} control result(s) will be removed with it.` : "";
  } else {
    const rec = reg.counterparties.find((x) => x.id === id); if (!rec) notFound();
    form = <CounterpartyForm rec={rec} />;
  }
  const history = s.log.filter((x) => x.target === id).reverse();
  const del = DELETE[kind as keyof typeof DELETE];

  return (
    <>
      <p className="small"><a href={kind === "system" ? "/register?view=systems" : kind === "counterparty" ? "/register?view=counterparties" : kind === "flow" ? `/register#${reg.flows.find((x) => x.id === id)?.activityId ?? ""}` : `/register#${id}`}>← Register</a></p>
      <h1>{TITLES[kind]} {id}{kind === "flow" && reg.flows.find((x) => x.id === id)?.name ? `: ${reg.flows.find((x) => x.id === id)!.name}` : ""}</h1>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {form}

      <h2>Delete</h2>
      <form action={del} className="panel">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back" value={`/register/${kind}/${id}`} />
        <p style={{ marginTop: 0 }}>Deleting removes {id} from the register. The change log keeps a record that it existed. {impact}</p>
        <div className="actions-row">
          <label className="inline"><input type="checkbox" required /> I want to delete {id}</label>
          <button className="danger" type="submit">Delete</button>
        </div>
      </form>

      <h2>History</h2>
      {history.length === 0 ? <p className="muted">No logged changes.</p> : (
        <div className="tablewrap"><table>
          <thead><tr><th style={{ width: 150 }}>When (UTC)</th><th style={{ width: 140 }}>Role</th><th style={{ width: 110 }}>Action</th><th>Detail</th></tr></thead>
          <tbody>{history.map((x, i) => (
            <tr key={i}><td className="small">{x.at.slice(0, 19).replace("T", " ")}</td><td>{x.by.replace("_", " ")}</td><td>{x.action}</td>
              <td className="small" style={{ wordBreak: "break-word" }}>{x.detail ?? ""}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
