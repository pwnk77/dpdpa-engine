import { LICENCE_CODES, licenceLabel } from "../../src/licences";
import { BUSINESS_CODES, businessLabel } from "../../src/business";
import { saveScoping } from "../../lib/actions";
import { getQuestionnaire } from "../../lib/store";
import { loadView } from "../../lib/view";
import { runScoping } from "../../src/scoping";
import { ScopingForm, type ScopingQuestion, type ScopingSection } from "./ScopingForm";

const label = (s: string) => (LICENCE_CODES.has(s) ? licenceLabel(s) : BUSINESS_CODES.has(s) ? businessLabel(s) : s.replace(/_/g, " "));

// The questionnaire reads in five parts, in the order the questions are numbered.
const SECTIONS: { id: string; title: string; note: string; ids: string[] }[] = [
  { id: "org", title: "The organisation", note: "Who the client is, and how much personal data it holds.", ids: ["B01", "B02", "B03"] },
  { id: "data", title: "Data and the people it concerns", note: "The categories that switch modules on: children, health, financial, profiling, staff and B2B contacts.", ids: ["B04", "B05", "B06", "B07", "B08", "B09"] },
  { id: "flow", title: "Where data goes, and what watches it", note: "Transfers and group sharing, cameras and biometrics, automated decisions, consent managers.", ids: ["B10", "B11", "B12", "B13", "B14"] },
  { id: "work", title: "Functions, products and scope", note: "The teams that hold data, and the business lines in scope.", ids: ["B15", "B16"] },
  { id: "lic", title: "Licences and sector rules", note: "Registrations and activities that bind extra rules from RBI, SEBI, IRDAI, DoT and others.", ids: ["B17", "B18", "B19"] },
];

export default async function Scoping({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; draft?: string }> }) {
  const sp = await searchParams;
  const { store, e, lib, discrepancies, scopingComplete, scopingErrors } = await loadView();
  const q = getQuestionnaire(e.libraryVersion);
  const answers = store.scopingAnswers ?? {};
  const started = !!store.scopingAnswers;
  const result = scopingComplete ? runScoping(q, answers) : undefined;

  // Per-question problems, from the saved answers (only once something has been saved).
  const problems: Record<string, string> = {};
  if (started) for (const err of scopingErrors) {
    const [id, ...rest] = err.split(": ");
    problems[id] = rest.join(": ") === "required" ? "Needs an answer" : rest.join(": ");
  }

  const byId = new Map(q.questions.map((question) => [question.id, question]));
  const used = new Set<string>();
  const toQuestion = (question: (typeof q.questions)[number]): ScopingQuestion => {
    used.add(question.id);
    return {
      id: question.id,
      text: question.text,
      type: question.type,
      options: question.options?.map((o) => ({ value: o, label: label(o) })),
    };
  };
  const sections: ScopingSection[] = SECTIONS.map((s) => ({
    id: s.id,
    title: s.title,
    note: s.note,
    questions: s.ids.map((id) => byId.get(id)).filter(Boolean).map((x) => toQuestion(x!)),
  }));
  // A newer library may add questions: they go into a final section rather than being lost.
  const leftovers = q.questions.filter((question) => !used.has(question.id));
  if (leftovers.length) sections.push({ id: "more", title: "More questions", note: "Added by this library version.", questions: leftovers.map(toQuestion) });

  return (
    <>
      <h1>Scoping (Part B)</h1>
      <p className="lead">Phase 0. Every question is a fact the client can confirm. The answers switch overlays on, raise discovery follow-ups and seed the silo list. You can save a draft at any point; nothing you have entered is lost. <a href="/guide#scoping">How this works</a></p>
      {sp.error && <div className="notice error" style={{ whiteSpace: "pre-wrap" }}>{sp.error}</div>}
      {sp.saved && <div className="notice ok">Scoping saved. The modules that apply have been updated.</div>}
      {started && !scopingComplete && (
        <div className="notice warn">
          Draft saved. {Object.keys(problems).length} question{Object.keys(problems).length === 1 ? "" : "s"} still need{Object.keys(problems).length === 1 ? "s" : ""} an answer:{" "}
          {Object.keys(problems).map((id, i) => <span key={id}>{i > 0 && ", "}<a href={`#q-${id}`}>{id}</a></span>)}.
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

      <ScopingForm action={saveScoping} sections={sections} initial={answers} problems={problems} />
    </>
  );
}
