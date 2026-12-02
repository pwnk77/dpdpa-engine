import { setEscalator, signOffWorkshop } from "../../lib/actions";
import { currentRole } from "../../lib/store";
import { workshopView } from "../../lib/view";
import { ESCALATOR_INFO } from "../../src/workshop";
import type { Escalator } from "../../src/types";

const SETTABLE: Escalator[] = ["unauthorised_exposure", "channel_wide_failure"];
const AUTO: Record<string, string> = {
  processor_without_contract: "Processor without a contract (set automatically from the register)",
  systemic: "Systemic: the same failure across activities (set automatically)",
};

export default async function Workshop({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { e, cards, suggestions, assessError } = await workshopView();
  const role = await currentRole();
  if (assessError) return <><h1>Scoring workshop</h1><div className="notice error">{assessError}</div></>;
  const w = e.workshop;
  const locked = !!w && role !== "partner";
  const suggested = cards.filter((c) => suggestions.get(c.gap.key)?.length).length;

  return (
    <>
      <h1>Scoring workshop</h1>
      <p className="lead">
        Go through each gap with its finding and evidence, and decide whether its impact is worse than the base score shows (Part I.2).
        An escalator needs a written reason. When the team agrees, the partner signs off, and later changes need the partner. Everything is logged.
      </p>
      {sp.error && <div className="notice error">{sp.error}</div>}

      <div className="panel">
        {w ? (
          <p style={{ margin: 0 }}>
            <strong>Signed off</strong> by {w.signedOffBy} on {w.signedOffOn}.
            {w.changedSince && <span className="band-High"> Escalators have changed since; sign off again.</span>}
            {role !== "partner" && <span className="muted"> Only the partner can change escalators now.</span>}
          </p>
        ) : <p style={{ margin: 0 }}>Not signed off yet. {cards.length} gap{cards.length === 1 ? "" : "s"} to review{suggested ? `; ${suggested} with a suggested escalator` : ""}.</p>}
        {role === "partner" && cards.length > 0 && (!w || w.changedSince) && (
          <form action={signOffWorkshop} style={{ marginTop: 8 }}><button type="submit">Sign off the workshop</button></form>
        )}
      </div>

      <details className="small" style={{ margin: "12px 0" }}><summary>What the escalators mean</summary>
        <ul>{SETTABLE.map((x) => <li key={x}><strong>{ESCALATOR_INFO[x].label}</strong> ({ESCALATOR_INFO[x].effect}): {ESCALATOR_INFO[x].when}</li>)}</ul>
      </details>

      {cards.length === 0 && <div className="empty">No gaps yet. Hold the workshop once testing has produced gaps.</div>}
      {cards.map(({ gap: g, subjectName, base, finding, evidence, manual }) => {
        const sug = suggestions.get(g.key) ?? [];
        const auto = g.escalators.filter((x) => !SETTABLE.includes(x as Escalator));
        return (
          <div key={g.key} id={g.key} className="panel workitem" style={{ borderLeftColor: `var(--${g.band.toLowerCase()}, #999)` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <div><strong>{g.requirementId}</strong> · {subjectName} <span className="muted small">({g.key})</span>
                <div className="small">{g.finding}</div></div>
              <div style={{ textAlign: "right" }}>
                <div className={`band-${g.band}`}><strong>{g.band} {g.score}</strong> <span className="small">L{g.likelihood} × I{g.impact}</span></div>
                {base && base.score !== g.score && <div className="small muted">Before escalators: {base.band} {base.score} (I{base.impact})</div>}
              </div>
            </div>
            <div className="recorded small">
              <div><strong>Finding:</strong> {finding || <span className="muted">none recorded</span>}</div>
              <div><strong>Evidence:</strong> {evidence.length ? evidence.map((x) => `${x.id} tier ${x.tier}: ${x.file ? x.file.name : x.location}${x.shows ? ` (${x.shows})` : ""}`).join("; ") : <span className="muted">none</span>}</div>
              <details><summary>Why this score</summary><ul>{g.reasons.map((r) => <li key={r}>{r}</li>)}</ul></details>
              {auto.length > 0 && <div className="muted">{auto.map((x) => AUTO[x] ?? x).join("; ")}</div>}
            </div>
            {sug.map((s) => <div key={s.escalator} className="hint small">Consider <strong>{ESCALATOR_INFO[s.escalator].label.toLowerCase()}</strong>: {s.why}</div>)}
            {SETTABLE.map((esc) => {
              const m = manual.find((x) => x.escalator === esc);
              return m ? (
                <form key={esc} action={setEscalator} className="small" style={{ marginTop: 6 }}>
                  <input type="hidden" name="gapKey" value={g.key} /><input type="hidden" name="escalator" value={esc} /><input type="hidden" name="on" value="0" />
                  <strong>{ESCALATOR_INFO[esc].label}</strong>: {m.reason ?? <span className="muted">no reason recorded</span>}
                  <span className="muted"> · {m.who ?? m.setBy}{m.setOn ? `, ${m.setOn}` : ""}</span>
                  {!locked && <> <button className="link" type="submit">clear</button></>}
                </form>
              ) : !locked && (
                <form key={esc} action={setEscalator} className="wi-form small" style={{ marginTop: 6 }}>
                  <input type="hidden" name="gapKey" value={g.key} /><input type="hidden" name="escalator" value={esc} /><input type="hidden" name="on" value="1" />
                  <span>{ESCALATOR_INFO[esc].label} ({ESCALATOR_INFO[esc].effect})</span>
                  <input name="reason" placeholder="Reason (required)" size={40} />
                  <button className="ghost" type="submit">Set</button>
                </form>
              );
            })}
          </div>
        );
      })}
    </>
  );
}
