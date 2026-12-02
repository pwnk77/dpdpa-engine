import { controlGrid, type Cell } from "../../lib/view";

function cls(c: Cell) {
  if (c.kind === "untested") return "untested";
  if (c.kind !== "scored") return "";
  if (c.score >= c.target) return "ok";
  return c.target - c.score === 1 && c.score >= 3 ? "near" : "bad";
}

export default async function Controls() {
  const { rows, controls, e } = await controlGrid();
  const total = rows.reduce((n, r) => n + Object.values(r.cells).filter((c) => c.kind !== "na").length, 0);
  const below = rows.reduce((n, r) => n + Object.values(r.cells).filter((c) => c.kind === "scored" && c.score < c.target).length, 0);
  const untested = rows.reduce((n, r) => n + Object.values(r.cells).filter((c) => c.kind === "untested").length, 0);

  return (
    <>
      <h1>Technical controls (Part E)</h1>
      <p className="lead">
        Every system against every DP-T control. Each cell shows the effective score over its target, after the evidence cap.
        {" "}{below} of {total} applicable tests are below target; {untested} are not yet tested. Click a cell to record a score. <a href="/guide#controls">How to read this grid</a>
      </p>
      <div className="legend">
        <span className="l-ok">at or above target</span><span className="l-near">score 3, one below</span>
        <span className="l-bad">score 2 or below, under target</span><span className="l-un">not tested</span><span className="l-na">does not apply</span>
      </div>
      {rows.length === 0 && <div className="empty">No systems in the register yet. <a href="/register#systems">Add a system</a> to start technical testing.</div>}
      {rows.length > 0 && <div className="tablewrap">
        <table className="grid-ctl">
          <thead><tr>
            <th className="sys">System</th>
            {controls.map((c) => <th key={c.id} className="c" title={c.name}>{c.id.replace("DP-", "")}</th>)}
          </tr></thead>
          <tbody>{rows.map(({ sys, cells }) => (
            <tr key={sys.id}>
              <td className="sys"><strong>{sys.name}</strong><div className="muted small">{sys.id} · {sys.hostingRegion ?? "?"} · {(sys.dataClassification ?? []).join(", ") || "unclassified"}</div></td>
              {controls.map((c) => {
                const cell = cells[c.id];
                if (cell.kind === "na") return <td key={c.id} className="na" title={`${c.id} does not apply`} />;
                const text = cell.kind === "scored" ? `${cell.score}/${cell.target}${cell.capped ? "*" : ""}` : `–/${cell.target}`;
                const title = `${c.id} ${c.name}${cell.kind === "scored" && cell.capped ? ` (recorded ${cell.recorded}, capped by evidence)` : ""}`;
                return <td key={c.id}><a className={`cell ${cls(cell)}`} href={`/controls/${sys.id}/${c.id}`} title={title}>{text}</a></td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>}
      {controls.length > 0 && (
        <details style={{ marginTop: 10 }}><summary className="small">What each column is</summary>
          <ul className="small ctl-key">{controls.map((c) => <li key={c.id}><strong>{c.id.replace("DP-", "")}</strong> {c.name}</li>)}</ul>
        </details>
      )}
      <p className="muted small">* Recorded score reduced by the evidence cap (E.1, G.1). Targets follow E.2 and the active overlays ({e.activeOverlays.join(", ") || "none"}).</p>
    </>
  );
}
