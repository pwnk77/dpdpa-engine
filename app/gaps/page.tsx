import { loadView } from "../../lib/view";

export default async function Gaps({ searchParams }: { searchParams: Promise<{ band?: string }> }) {
  const sp = await searchParams;
  const { assessment: a, assessError, e } = await loadView();
  if (!a) return <><h1>Gap register</h1><div className="notice error">{assessError}</div></>;
  const gaps = sp.band ? a.gaps.filter((g) => g.band === sp.band && !g.advisory) : a.gaps;

  return (
    <>
      <h1>Gap and risk register</h1>
      <p className="lead">
        Generated from the recorded results; nothing here is typed in. Likelihood × impact per Part I, with the reasons shown. Escalators are decided at the <a href="/workshop">scoring workshop</a>. Sector rule gaps carry their regulator; gaps on draft or recommended rules are advisory and left out of the band counts. <a href="/guide#gaps">How to read this</a>
        {sp.band && <> Showing {sp.band} only. <a href="/gaps">Show all</a>.</>}
      </p>
      {gaps.length === 0 && <div className="empty">No gaps yet. Gaps appear here as obligation results and control scores are recorded.</div>}
      <div className="tablewrap"><table>
        <thead><tr><th>Band</th><th className="num">Score</th><th className="num">L</th><th className="num">I</th><th>Gap</th><th>Finding</th><th>Linked</th><th>Horizon</th></tr></thead>
        <tbody>{gaps.map((g) => (
          <tr key={g.key} id={g.key}>
            <td className={g.advisory ? "muted" : `band-${g.band}`}>{g.advisory ? "Advisory" : g.band}</td>
            <td className="num">{g.score}</td><td className="num">{g.likelihood}</td><td className="num">{g.impact}</td>
            <td>
              <a href={`/assess/${g.subjectId}#${g.key.replace("|", "-")}`}>{g.key}</a>
            </td>
            <td>
              {g.finding}
              {g.provisional && <div className="muted small">Provisional: a paired control is not yet tested.</div>}
              {g.escalators.length > 0 && <div className="muted small">Escalators: {g.escalators.join(", ").replace(/_/g, " ")}</div>}
              {g.openQuestions.length > 0 && <div className="note">Rests on open question{g.openQuestions.length > 1 ? "s" : ""}: {g.openQuestions.map((id, i) => <span key={id}>{i > 0 && ", "}<a href={`/questions#${id}`}>{id}</a></span>)}</div>}
              <details><summary className="small">Why this score</summary><ul className="small">{g.reasons.map((r) => <li key={r}>{r}</li>)}</ul></details>
              {e.escalators.filter((x) => x.gapKey === g.key).map((x) => <div key={x.escalator} className="small">Escalated: {x.escalator.replace(/_/g, " ")}{x.reason ? ` (${x.reason})` : ""}</div>)}
              <a className="small" href={`/workshop#${g.key}`}>{e.workshop ? "View in the scoring workshop" : "Review in the scoring workshop"}</a>
            </td>
            <td className="small">{g.linked.join(", ") || "—"}</td>
            <td className="small">{g.horizon}</td>
          </tr>
        ))}</tbody>
      </table></div>

      {a.openObligations.length > 0 && <>
        <h2>Obligations held open</h2>
        <p className="muted small">Met on paper, but a paired control is below target, so the obligation is not closed (F.2 step 6).</p>
        <ul>{a.openObligations.map((o) => <li key={o.key}><strong>{o.key}</strong>: {o.note}</li>)}</ul>
      </>}
    </>
  );
}
