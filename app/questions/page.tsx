import { addQuestion, editQuestion, reopenQuestion, resolveQuestion } from "../../lib/actions";
import { loadView } from "../../lib/view";

const KIND: Record<string, string> = {
  legal_interpretation: "Legal interpretation",
  factual: "Factual (client to confirm)",
  client_decision: "Client decision",
};

export default async function Questions({ searchParams }: { searchParams: Promise<{ error?: string; link?: string }> }) {
  const sp = await searchParams;
  const { e, assessment } = await loadView();
  const all = e.openQuestions ?? [];
  const open = all.filter((q) => q.status === "open");
  const resolved = all.filter((q) => q.status === "resolved");
  const gapsFor = (id: string) => (assessment?.gaps ?? []).filter((g) => g.openQuestions.includes(id));

  return (
    <>
      <h1>Open questions</h1>
      <p className="lead">
        Where the law is unsettled, a fact is unconfirmed, or the client has not decided, record it here with the assumption scoring relies on meanwhile.
        Gaps that rest on an open question are flagged in the gap register. <a href="/guide#questions">How this works</a>
      </p>
      {sp.error && <div className="notice error">{sp.error}</div>}

      <h2>Open ({open.length})</h2>
      {open.length === 0 && <div className="empty">No open questions.</div>}
      {open.map((q) => {
        const gaps = gapsFor(q.id);
        return (
          <div key={q.id} id={q.id} className="panel" style={{ marginBottom: 12 }}>
            <div className="inline" style={{ justifyContent: "space-between" }}>
              <strong>{q.id} · {q.question}</strong>
              <span className="muted small">{KIND[q.kind]} · owner {q.owner} · raised {q.raisedOn} by {q.raisedBy.replace("_", " ")}</span>
            </div>
            <p style={{ margin: "8px 0" }}><span className="muted">Assumed meanwhile:</span> {q.assumption}</p>
            <p className="small" style={{ margin: "0 0 8px" }}>
              <span className="muted">Linked to:</span> {q.links.length ? q.links.join(", ") : "nothing specific"}
              {" · "}<span className="muted">Gaps resting on it:</span>{" "}
              {gaps.length ? gaps.map((g, i) => <span key={g.key}>{i > 0 && ", "}<a href={`/gaps#${g.key}`} className={`band-${g.band}`}>{g.key}</a></span>) : "none currently"}
            </p>
            <form action={resolveQuestion} className="inline">
              <input type="hidden" name="id" value={q.id} />
              <input name="resolution" placeholder="How it was resolved" size={50} required />
              <button type="submit">Resolve</button>
              {q.kind === "legal_interpretation" && <span className="muted small">Partner only</span>}
            </form>
            <details style={{ marginTop: 8 }}><summary className="small">Edit</summary>
              <form action={editQuestion} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={q.id} />
                <div className="form-row"><label>Question</label><textarea name="question" rows={2} cols={70} required defaultValue={q.question} /></div>
                <div className="form-row"><label>Type</label><select name="kind" defaultValue={q.kind}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="form-row"><label>Assumed meanwhile</label><input name="assumption" size={70} required defaultValue={q.assumption} /></div>
                <div className="form-row"><label>Linked to</label><input name="links" size={50} defaultValue={q.links.join(", ")} /></div>
                <div className="form-row"><label>Owner</label><input name="owner" defaultValue={q.owner} /></div>
                <button type="submit">Save changes</button>
              </form>
            </details>
          </div>
        );
      })}

      <h2>Raise a question</h2>
      <form action={addQuestion} className="panel">
        <div className="form-row"><label>Question</label><textarea name="question" rows={2} cols={70} required placeholder="e.g. Does the CRM vendor's US support access count as a transfer under s. 16?" /></div>
        <div className="form-row"><label>Type</label>
          <select name="kind" defaultValue="legal_interpretation">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="form-row"><label>Assumed meanwhile</label><input name="assumption" size={70} required placeholder="What scoring treats as true until this is resolved" /></div>
        <div className="form-row"><label>Linked to</label>
          <div><input name="links" size={50} defaultValue={sp.link ?? ""} placeholder="PA-002, SYS-002, OB-13, DP-T14, OB-07|ENTITY" />
            <div className="muted small">Comma-separated. Any gap involving one of these records or requirements is flagged.</div></div></div>
        <div className="form-row"><label>Owner</label><input name="owner" placeholder="Who will resolve it" /></div>
        <button type="submit">Raise question</button>
      </form>

      {resolved.length > 0 && <>
        <h2>Resolved ({resolved.length})</h2>
        <div className="tablewrap"><table>
          <thead><tr><th style={{ width: 70 }}>ID</th><th>Question</th><th>Assumed</th><th>Resolution</th><th style={{ width: 100 }}>Resolved</th><th style={{ width: 90 }}></th></tr></thead>
          <tbody>{resolved.map((q) => (
            <tr key={q.id} id={q.id}>
              <td>{q.id}</td><td>{q.question}<div className="muted small">{KIND[q.kind]} · {q.links.join(", ")}</div></td>
              <td className="small">{q.assumption}</td><td className="small">{q.resolution}</td><td className="small">{q.resolvedOn}</td>
              <td><form action={reopenQuestion}><input type="hidden" name="id" value={q.id} /><button className="ghost" type="submit">Reopen</button></form></td>
            </tr>
          ))}</tbody>
        </table></div>
        <p className="muted small">When a question is resolved, check the scores of the gaps it was linked to: the assumption they rested on has changed.</p>
      </>}
    </>
  );
}
