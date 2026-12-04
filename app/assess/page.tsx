import { queueView } from "../../lib/view";
import type { QueueRow } from "../../src/workspace";

function Row({ r, primary }: { r: QueueRow; primary: boolean }) {
  const done = r.total > 0 && r.recorded === r.total;
  const pct = r.total ? Math.round((r.recorded / r.total) * 100) : 0;
  return (
    <tr>
      <td>
        <a href={`/assess/${r.id}`}><strong>{r.name}</strong></a>
        <div className="muted small">{r.id === "ENTITY" ? r.detail : `${r.id} · ${r.detail}`}</div>
      </td>
      <td style={{ width: 220 }}>
        <div className="bar"><div style={{ width: `${pct}%` }} className={done ? "full" : ""} /></div>
        <div className="small muted">{r.recorded} of {r.total} recorded</div>
      </td>
      <td className="small" style={{ width: 90 }}>{r.gaps ? <a href={`/gaps`} className="band-High">{r.gaps} gap{r.gaps === 1 ? "" : "s"}</a> : <span className="muted">—</span>}</td>
      <td className="small" style={{ width: 150 }}>{r.technical ? "Technical reviewer" : "Associate"}</td>
      <td style={{ width: 120 }}><a className={primary ? "button" : "button ghost"} href={`/assess/${r.id}`}>{done ? "Review" : r.recorded ? "Continue" : "Start"}</a></td>
    </tr>
  );
}

export default async function Queue() {
  const { queue, gate, e, assessError } = await queueView();
  if (assessError) return <><h1>Assessment</h1><div className="notice error">{assessError}</div></>;
  const groups = [
    ["Company-wide", queue.filter((r) => r.kind === "entity")],
    ["Processing activities", queue.filter((r) => r.kind === "activity")],
    ["Systems", queue.filter((r) => r.kind === "system")],
  ] as const;
  const total = queue.reduce((n, r) => n + r.total, 0);
  const recorded = queue.reduce((n, r) => n + r.recorded, 0);
  const pct = total ? Math.round((recorded / total) * 100) : 0;
  const next = queue.find((r) => r.recorded < r.total);

  return (
    <>
      <h1>Assessment</h1>
      <p className="lead">
        Work through {e.client} one subject at a time. Each page holds every test that applies to it: DPDPA obligations, sector rules and, for systems, technical controls.
        {" "}<a href="/guide#assess">How this works</a>
      </p>

      <div className="panel" style={{ marginBottom: 20, display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px", minWidth: 220 }}>
          <div className="small muted" style={{ marginBottom: 4 }}>{recorded} of {total} tests recorded across {queue.length} subjects</div>
          <div className="bar" style={{ margin: 0, height: 6 }}><div style={{ width: `${pct}%` }} className={pct === 100 ? "full" : ""} /></div>
        </div>
        <div className="small muted" style={{ flex: "0 1 auto" }}>
          {next ? <>Next up: <a href={`/assess/${next.id}`}><strong>{next.name}</strong></a> ({next.recorded} of {next.total})</> : "Every subject has a recorded result."}
        </div>
      </div>

      {!gate.open && <div className="notice warn">The register isn&apos;t ready for testing yet ({gate.blockers.length} to resolve on the <a href="/register">register</a>). You can draft results, but they may change once mapping is finished.</div>}

      {groups.map(([label, rows]) => (
        <section key={label}>
          <h2>{label}</h2>
          {rows.length === 0 ? <div className="empty">None in the register yet.</div> : (
            <div className="tablewrap"><table>
              <thead><tr><th>Subject</th><th>Progress</th><th>Gaps</th><th>Recorded by</th><th></th></tr></thead>
              <tbody>{rows.map((r) => <Row key={r.id} r={r} primary={r.id === next?.id} />)}</tbody>
            </table></div>
          )}
        </section>
      ))}
      <p className="muted small" style={{ marginTop: 16 }}>
        For a view across subjects, see the <a href="/obligations">obligations overview</a>, <a href="/sector">sector rules</a> and the <a href="/controls">technical controls grid</a>.
      </p>
    </>
  );
}
