import { loadView } from "../../lib/view";

const BANDS = ["Critical", "High", "Medium", "Low"] as const;

export default async function Gaps({ searchParams }: { searchParams: Promise<{ band?: string }> }) {
  const sp = await searchParams;
  const { assessment: a, assessError, e } = await loadView();
  if (!a) return <><h1>Gap register</h1><div className="notice error">{assessError}</div></>;
  const band = BANDS.includes(sp.band as (typeof BANDS)[number]) ? sp.band : sp.band === "Advisory" ? "Advisory" : undefined;
  const all = a.gaps;
  const gaps = band === "Advisory" ? all.filter((g) => g.advisory)
    : band ? all.filter((g) => g.band === band && !g.advisory)
    : all;
  const count = (b: string) => all.filter((g) => g.band === b && !g.advisory).length;
  const advisory = all.filter((g) => g.advisory).length;

  return (
    <>
      <h1>Gap and risk register</h1>
      <p className="lead">
        Generated from the recorded results; nothing here is typed in. Likelihood × impact per Part I, with the reasons shown.
        Escalators are decided at the <a href="/workshop">scoring workshop</a>. Sector rule gaps carry their regulator; gaps on draft or recommended rules are advisory and left out of the band counts.
        {" "}<a href="/guide#gaps">How to read this</a>
      </p>

      <div className="chips">
        <a className={`chip${band ? "" : " on"}`} href="/gaps">All <b>{all.length}</b></a>
        {BANDS.map((b) => (
          <a key={b} className={`chip c-${b}${band === b ? " on" : ""}`} href={`/gaps?band=${b}`}>
            <span className="dot" aria-hidden="true" />{b} <b>{count(b)}</b>
          </a>
        ))}
        {advisory > 0 && <a className={`chip${band === "Advisory" ? " on" : ""}`} href="/gaps?band=Advisory">Advisory <b>{advisory}</b></a>}
      </div>

      {gaps.length === 0 && (
        <div className="empty">
          {all.length === 0
            ? "No gaps yet. Gaps appear here as obligation results and control scores are recorded."
            : `No ${band?.toLowerCase()} gaps on this engagement.`}
        </div>
      )}

      {gaps.length > 0 && (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Band</th><th className="num">Score</th><th className="num">L</th><th className="num">I</th><th>Gap</th><th>Finding</th><th>Linked</th><th>Horizon</th></tr></thead>
            <tbody>{gaps.map((g) => (
              <tr key={g.key} id={g.key}>
                <td className={g.advisory ? "muted" : `band-${g.band}`}>{g.advisory ? "Advisory" : g.band}</td>
                <td className="num"><strong>{g.score}</strong></td>
                <td className="num">{g.likelihood}</td>
                <td className="num">{g.impact}</td>
                <td><a href={`/assess/${g.subjectId}#${g.key.replace("|", "-")}`}>{g.key}</a></td>
                <td>
                  {g.finding}
                  {g.provisional && <div className="muted small">Provisional: a paired control is not yet tested.</div>}
                  {g.escalators.length > 0 && <div className="muted small">Escalators: {g.escalators.join(", ").replace(/_/g, " ")}</div>}
                  {g.openQuestions.length > 0 && <div className="note">Rests on open question{g.openQuestions.length > 1 ? "s" : ""}: {g.openQuestions.map((id, i) => <span key={id}>{i > 0 && ", "}<a href={`/questions#${id}`}>{id}</a></span>)}</div>}
                  <details><summary>Why this score</summary><ul>{g.reasons.map((r) => <li key={r}>{r}</li>)}</ul></details>
                  {e.escalators.filter((x) => x.gapKey === g.key).map((x) => <div key={x.escalator} className="small">Escalated: {x.escalator.replace(/_/g, " ")}{x.reason ? ` (${x.reason})` : ""}</div>)}
                  <a className="small" href={`/workshop#${g.key}`}>{e.workshop ? "View in the scoring workshop" : "Review in the scoring workshop"}</a>
                </td>
                <td className="small">{g.linked.join(", ") || "—"}</td>
                <td className="small">{g.horizon}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {a.openObligations.length > 0 && <>
        <h2>Obligations held open</h2>
        <p className="muted small">Met on paper, but a paired control is below target, so the obligation is not closed (F.2 step 6).</p>
        <ul>{a.openObligations.map((o) => <li key={o.key}><strong>{o.key}</strong>: {o.note}</li>)}</ul>
      </>}
    </>
  );
}
