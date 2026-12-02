import { LICENCE_CODES, licenceLabel } from "../../src/licences";
import { BUSINESS_CODES, businessLabel } from "../../src/business";
import { saveScoping } from "../../lib/actions";
import { getQuestionnaire } from "../../lib/store";
import { loadView } from "../../lib/view";
import { runScoping } from "../../src/scoping";

const label = (s: string) => (LICENCE_CODES.has(s) ? licenceLabel(s) : BUSINESS_CODES.has(s) ? businessLabel(s) : s.replace(/_/g, " "));

export default async function Scoping({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; draft?: string }> }) {
  const sp = await searchParams;
  const { store, e, lib, discrepancies, scopingComplete, scopingErrors } = await loadView();
  const q = getQuestionnaire(e.libraryVersion);
  const answers = store.scopingAnswers ?? {};
  const started = !!store.scopingAnswers;
  const result = scopingComplete ? runScoping(q, answers) : undefined;

  // Per-question problems, from the saved answers (only once something has been saved).
  const problems = new Map<string, string>();
  if (started) for (const err of scopingErrors) {
    const [id, ...rest] = err.split(": ");
    problems.set(id, rest.join(": ") === "required" ? "Needs an answer" : rest.join(": "));
  }

  return (
    <>
      <h1>Scoping (Part B)</h1>
      <p className="lead">Phase 0. Every question is a fact the client can confirm. The answers switch overlays on, raise discovery follow-ups and seed the silo list. You can save a draft at any point; nothing you have entered is lost. <a href="/guide#scoping">How this works</a></p>
      {sp.error && <div className="notice error" style={{ whiteSpace: "pre-wrap" }}>{sp.error}</div>}
      {sp.saved && <div className="notice ok">Scoping saved. The modules that apply have been updated.</div>}
      {started && !scopingComplete && (
        <div className="notice warn">
          Draft saved. {problems.size} question{problems.size === 1 ? "" : "s"} still need{problems.size === 1 ? "s" : ""} an answer:{" "}
          {[...problems.keys()].map((id, i) => <span key={id}>{i > 0 && ", "}<a href={`#q-${id}`}>{id}</a></span>)}.
          {" "}Overlays {e.activeOverlays.length ? "still reflect the last complete scoping" : "are not set until scoping is complete"}.
        </div>
      )}

      {result && (
        <div className="grid2" style={{ marginBottom: 20 }}>
          <div className="panel">
            <h2 style={{ marginTop: 0 }}>Modules switched on</h2>
            <p className="muted small" style={{ marginTop: -6 }}>Add-on sets of checks (overlays) that apply because of the answers below.</p>
            {result.activeOverlays.length === 0 ? <p className="muted">None.</p> : (
              <ul>{result.activeOverlays.map((o) => <li key={o}><strong>{lib.overlays.get(o)?.name}</strong> <span className="muted small">({result.reasons[o].join("; ")})</span></li>)}</ul>
            )}
            {result.flagged.length > 0 && <>
              <h2>Confirm in discovery</h2>
              <ul>{result.flagged.map((f) => <li key={f.overlay}>{lib.overlays.get(f.overlay)?.name}: <span className="muted small">{f.reason}</span></li>)}</ul>
            </>}
          </div>
          <div className="panel">
            <h2 style={{ marginTop: 0 }}>Discovery plan items</h2>
            {result.followUps.length ? <ul>{result.followUps.map((f) => <li key={f}>{f}</li>)}</ul> : <p className="muted">None.</p>}
            <h2>Silo seed</h2>
            <p>{result.siloSeed.map(label).join(", ")}</p>
            {discrepancies.length > 0 && <>
              <h2>Scoping vs register</h2>
              {discrepancies.map((d) => <div key={d.overlay + d.kind} className="notice warn small">{d.note}</div>)}
            </>}
          </div>
        </div>
      )}

      <form action={saveScoping} className="panel">
        {q.questions.map((question) => {
          const v = answers[question.id];
          const problem = problems.get(question.id);
          return (
            <div className={`form-row${problem ? " missing" : ""}`} key={question.id} id={`q-${question.id}`}>
              <label>{question.id}</label>
              <div>
                <div style={{ marginBottom: 6 }}>{question.text}</div>
                {question.type === "text" && <textarea name={question.id} rows={2} cols={70} defaultValue={(v as string) ?? ""} />}
                {question.type === "single" && (
                  <div className="checks">
                    {question.options!.map((o) => (
                      <label key={o}><input type="radio" name={question.id} value={o} defaultChecked={v === o} /> {label(o)}</label>
                    ))}
                  </div>
                )}
                {question.type === "multi" && (
                  <div className="checks">
                    {question.options!.map((o) => (
                      <label key={o}><input type="checkbox" name={question.id} value={o} defaultChecked={Array.isArray(v) && v.includes(o)} /> {label(o)}</label>
                    ))}
                  </div>
                )}
                {problem && <div className="problem">{problem}</div>}
              </div>
            </div>
          );
        })}
        <div className="actions-row">
          <button type="submit">Save and run scoping</button>
          <span className="muted small">Saves your answers either way. Overlays update once every question is answered.</span>
        </div>
      </form>
    </>
  );
}
