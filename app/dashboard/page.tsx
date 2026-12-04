import { changesSince, CURRENT_LIBRARY } from "../../lib/store";
import { loadView } from "../../lib/view";
import { nextSteps, stages } from "../../lib/progress";

const STAGE_LINKS = [
  ["setup", "Set up", "/scoping"],
  ["map", "Map", "/register"],
  ["assess", "Assess", "/assess"],
  ["results", "Results", "/gaps"],
] as const;

function Donut({ pct, caption, sub }: { pct: number; caption: string; sub: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div className="donut-wrap">
      <div className="fig">
        <svg className="donut" width="104" height="104" viewBox="0 0 104 104" role="img" aria-label={`${caption}: ${v}%`}>
          <circle className="track" cx="52" cy="52" r={r} fill="none" strokeWidth="9" />
          <circle
            className={`val${v === 100 ? " full" : ""}`}
            cx="52" cy="52" r={r} fill="none" strokeWidth="9" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (c * v) / 100}
            transform="rotate(-90 52 52)"
          />
        </svg>
        <div className="cap"><b>{v}%</b><span>recorded</span></div>
      </div>
      <div className="legend2">
        <div>{caption}</div>
        <div>{sub}</div>
      </div>
    </div>
  );
}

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
  const cov = a?.coverage ?? { tested: 0, total: 0 };
  const pct = cov.total ? Math.round((cov.tested / cov.total) * 100) : 0;
  const openQs = (e.openQuestions ?? []).filter((q) => q.status === "open").length;
  const totalGaps = bands.reduce((n, b) => n + count(b), 0);

  return (
    <>
      <h1>Engagement dashboard</h1>
      <p className="lead">
        {e.client}: {e.register.activities.length} processing activities, {flows.length} flows and {e.register.systems.length} systems
        in the register. New to this? <a href="/start">Start here, in plain English</a>. Modules switched on: {e.activeOverlays.length ? e.activeOverlays.map((o) => lib.overlays.get(o)?.name ?? o).join(", ") : "none"}.
      </p>

      <div className="stagebar">
        {STAGE_LINKS.map(([k, label, href]) => (
          <a key={k} href={href}>
            <strong><span className={`dot ${st[k].state}`} aria-hidden="true" />{label}</strong>
            <span>{st[k].note}</span>
          </a>
        ))}
      </div>

      <div className="grid4">
        {bands.map((b) => (
          <a key={b} href={`/gaps?band=${b}`} className="panel stat">
            <div className={`n band-${b}`}>{count(b)}</div>
            <div className="l">{b} gaps</div>
          </a>
        ))}
      </div>

      {sp.error && <div className="notice error" style={{ marginTop: 16 }}>{sp.error}</div>}
      {assessError && <div className="notice error" style={{ marginTop: 16 }}>Assessment cannot run: {assessError}</div>}
      {e.libraryVersion !== CURRENT_LIBRARY && <div className="notice warn" style={{ marginTop: 16 }}>This engagement is on library v{e.libraryVersion}. It brings {changesSince(e.libraryVersion)}. A partner can move it across from <a href="/engagements">Engagements</a>.</div>}

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="panel nextsteps">
          <h2>What to do next</h2>
          {steps.length === 0
            ? <p className="muted small" style={{ margin: "0 0 0" }}>Nothing outstanding. Review the gap register and the roadmap with the client.</p>
            : <ol>{steps.slice(0, 6).map((s) => <li key={s.text}><span><a href={s.href}>{s.text}</a>{s.who && <span className="who"> · {s.who}</span>}</span></li>)}</ol>}
          {steps.length > 6 && <p className="muted small" style={{ margin: "10px 0 0" }}>And {steps.length - 6} more once these are done.</p>}
        </div>

        <div className="panel">
          <h2>Assessment coverage</h2>
          {a ? (
            <>
              <Donut pct={pct} caption={`${cov.tested} of ${cov.total} applicable tests recorded`} sub={cov.total ? `${cov.total - cov.tested} still to record` : "No tests apply yet"} />
              <p className="small" style={{ margin: "12px 0 4px" }}>
                {totalGaps === 0 ? "No gaps scored yet." : `${count("Critical") + count("High")} of ${totalGaps} gap${totalGaps === 1 ? "" : "s"} are High or Critical.`}
              </p>
              {store.scopingAnswers && !scopingComplete && <p className="small" style={{ margin: "0 0 4px" }}><a href="/scoping">Finish the scoping questions</a> so the right modules apply.</p>}
              {suggested.length > 0 && <p className="small" style={{ margin: "0 0 4px" }}>{suggested.length} module(s) may apply from what the scoping answers say. <a href="/scoping">Review</a>.</p>}
            </>
          ) : <p className="muted small">Not available.</p>}
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="panel">
          <h2>Ready for testing?</h2>
          <p style={{ margin: "0 0 8px" }}>
            <strong>{gate.open ? "Yes." : "Not yet."}</strong>{" "}
            {reconciled} of {flows.length} flows checked against the client&apos;s records.
          </p>
          {gate.blockers.length > 0 && <ul className="small" style={{ margin: 0 }}>{gate.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
          {gate.redFlags.length > 0 && (
            <details style={{ marginTop: 8 }}><summary>{gate.redFlags.length} issue(s) recorded as findings, which don&apos;t block testing</summary>
              <ul>{gate.redFlags.map((r) => <li key={r}>{r}</li>)}</ul></details>
          )}
        </div>

        <div className="panel">
          <h2>Open items</h2>
          <ul className="small" style={{ margin: "0 0 0", paddingLeft: 18 }}>
            {a && a.notAssessed.length > 0 && <li>{a.notAssessed.length} applicable tests not yet recorded.</li>}
            {a && a.openObligations.length > 0 && <li>{a.openObligations.length} obligation(s) met on paper, held open by a control below target.</li>}
            {sectorRules > 0 && <li><a href="/sector">{sectorRules} sector rule(s) apply</a>; {sectorGaps} gap(s){advisory ? `, plus ${advisory} advisory` : ""}.</li>}
            {openQs > 0 && <li><a href="/questions">{openQs} open question(s)</a>; {a?.gaps.filter((g) => g.openQuestions.length).length ?? 0} gap(s) rest on an assumption.</li>}
            {a && a.adjustments.length > 0 && <li>{a.adjustments.length} evidence adjustment(s): <a href="/gaps">see the register</a>.</li>}
            {!(a && a.notAssessed.length) && !(a && a.openObligations.length) && sectorRules === 0 && openQs === 0 && <li className="muted">Nothing open.</li>}
          </ul>
        </div>
      </div>

      {discrepancies.length > 0 && (
        <>
          <h2>Scoping checks</h2>
          {discrepancies.map((d) => <div key={d.overlay + d.kind} className="notice warn">{d.note}</div>)}
        </>
      )}

      <h2>Highest-scoring gaps</h2>
      {(a?.gaps.length ?? 0) === 0
        ? <div className="empty">No gaps yet. They appear once obligation results and control scores are recorded.</div>
        : (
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
        )}
    </>
  );
}
