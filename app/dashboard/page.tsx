import { changesSince, CURRENT_LIBRARY } from "../../lib/store";
import { loadView } from "../../lib/view";
import { nextSteps, stages } from "../../lib/progress";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const view = await loadView();
  const { e, store, gate, assessment: a, assessError, suggested, discrepancies, lib, scopingComplete } = view;
  const steps = nextSteps(view);
  const st = stages(view);
  const bands = ["Critical", "High", "Medium", "Low"] as const;
  const count = (b: string) => a?.gaps.filter((g) => g.band === b && !g.advisory).length ?? 0;
  const advisory = a?.gaps.filter((g) => g.advisory).length ?? 0;
  const sectorRules = a ? a.sectorApplicability.size : 0;
  const sectorGaps = a?.gaps.filter((g) => g.kind === "sector" && !g.advisory).length ?? 0;
  const flows = e.register.flows;
  const reconciled = flows.filter((f) => f.validation !== "silo_reported").length;

  return (
    <>
      <h1>Engagement dashboard</h1>
      <p className="lead">
        {e.register.activities.length} processing activities, {flows.length} flows and {e.register.systems.length} systems
        in the register. New to this? <a href="/start">Start here, in plain English</a>. Modules switched on: {e.activeOverlays.length ? e.activeOverlays.map((o) => lib.overlays.get(o)?.name ?? o).join(", ") : "none"}.
      </p>

      <div className="stagebar">
        {([["setup", "1 · Set up"], ["map", "2 · Map"], ["assess", "3 · Assess"], ["results", "4 · Results"]] as const).map(([k, label]) => (
          <div key={k}><strong className={`stage-${st[k].state}`}>{label} {({ done: "✓", doing: "●", todo: "○" })[st[k].state]}</strong><span>{st[k].note}</span></div>
        ))}
      </div>

      <div className="panel nextsteps" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Next steps</h2>
        {steps.length === 0
          ? <p className="muted" style={{ margin: "6px 0 0" }}>Nothing outstanding. Review the gap register and the roadmap with the client.</p>
          : <ol>{steps.slice(0, 6).map((s) => <li key={s.text}><a href={s.href}>{s.text}</a>{s.who && <span className="who"> · {s.who}</span>}</li>)}</ol>}
        {steps.length > 6 && <p className="muted small" style={{ margin: "6px 0 0" }}>And {steps.length - 6} more once these are done.</p>}
      </div>

      {sp.error && <div className="notice error">{sp.error}</div>}
      {assessError && <div className="notice error">Assessment cannot run: {assessError}</div>}
      {e.libraryVersion !== CURRENT_LIBRARY && <div className="notice warn">This engagement is on library v{e.libraryVersion}. It brings {changesSince(e.libraryVersion)}. A partner can move it across from <a href="/engagements">Engagements</a>.</div>}

      <div className="grid4">
        {bands.map((b) => (
          <a key={b} href={`/gaps?band=${b}`} className="panel stat" style={{ color: "inherit" }}>
            <div className={`n band-${b}`}>{count(b)}</div>
            <div className="l">{b} gaps</div>
          </a>
        ))}
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Ready for testing?</h2>
          <p style={{ margin: "0 0 8px" }}>
            <strong>{gate.open ? "Yes." : "Not yet."}</strong>{" "}
            {reconciled} of {flows.length} flows checked against the client's records. <span className="muted small">(Phase 3 gate)</span>
          </p>
          {gate.blockers.length > 0 && <ul className="small">{gate.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
          {gate.redFlags.length > 0 && (
            <details><summary>{gate.redFlags.length} issue(s) recorded as findings (don't block testing)</summary>
              <ul>{gate.redFlags.map((r) => <li key={r}>{r}</li>)}</ul></details>
          )}
        </div>
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Assessment coverage</h2>
          <p style={{ margin: "0 0 6px" }}>
            {a ? <>{a.notAssessed.length} applicable tests not yet recorded. {a.openObligations.length} obligation(s) met on paper but held open by a control below target.</> : "Not available."}
          </p>
          {sectorRules > 0 && (
            <p style={{ margin: "0 0 6px" }}><a href="/sector">{sectorRules} sector rule(s) apply</a>; {sectorGaps} gap(s){advisory ? `, plus ${advisory} advisory on draft or recommended rules` : ""}.</p>
          )}
          {(e.openQuestions ?? []).some((q) => q.status === "open") && (
            <p style={{ margin: "0 0 6px" }}><a href="/questions">{(e.openQuestions ?? []).filter((q) => q.status === "open").length} open question(s)</a>; {a?.gaps.filter((g) => g.openQuestions.length).length ?? 0} gap(s) rest on an assumption.</p>
          )}
          {a && a.adjustments.length > 0 && (
            <details><summary>{a.adjustments.length} evidence adjustment(s)</summary>
              <ul>{a.adjustments.map((x) => <li key={x}>{x}</li>)}</ul></details>
          )}
        </div>
      </div>

      {discrepancies.length > 0 && (
        <>
          <h2>Scoping checks</h2>
          {discrepancies.map((d) => <div key={d.overlay + d.kind} className="notice warn">{d.note}</div>)}
        </>
      )}

      <h2>Highest-scoring gaps</h2>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Band</th><th className="num">Score</th><th>Gap</th><th>Finding</th></tr></thead>
          <tbody>
            {(a?.gaps ?? []).slice(0, 8).map((g) => (
              <tr key={g.key}>
                <td className={`band-${g.band}`}>{g.band}</td>
                <td className="num">{g.score}</td>
                <td><a href={`/gaps#${g.key}`}>{g.key}</a></td>
                <td>{g.finding}{g.provisional && <span className="muted"> (provisional)</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
