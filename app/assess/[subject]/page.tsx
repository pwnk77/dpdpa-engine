import { notFound } from "next/navigation";
import { clearResult, recordControl, recordObligation, recordSectorResult } from "../../../lib/actions";
import { currentRole } from "../../../lib/store";
import { workspaceView } from "../../../lib/view";
import { basisLabel } from "../../../src/bases";
import { activityFacts } from "../../../src/register";
import { ENTITY } from "../../../src/types";
import type { WorkItem } from "../../../src/workspace";
import { EvidenceLine } from "../../components/EvidenceLine";
import { FileField } from "../../components/FileField";

const STATUS: Record<string, string> = { met: "Met", partial: "Partially met", not_met: "Not met", unknown: "Unknown", not_applicable: "Ruled out" };
const SCORE = ["0 Absent", "1 Ad hoc", "2 Documented", "3 Operating", "4 Monitored"];
const anchor = (key: string) => key.replace("|", "-");

function StatusLine({ i }: { i: WorkItem }) {
  if (!i.recorded) return <span className="st st-untested">Not recorded</span>;
  if (i.source === "control") {
    const ok = (i.score ?? 0) >= (i.target ?? 0);
    return <span className={`st ${ok ? "st-met" : "st-not_met"}`}>Score {i.score} of target {i.target}{i.recordedScore !== i.score && <span className="muted"> (recorded {i.recordedScore}, capped by evidence)</span>}</span>;
  }
  const shown = i.status === "not_applicable" ? "not_applicable" : i.effectiveStatus ?? i.status!;
  return <span className={`st st-${shown === "not_applicable" ? "untested" : shown}`}>{STATUS[shown]}{i.status !== shown && i.status !== "not_applicable" && <span className="muted"> (recorded as {STATUS[i.status!].toLowerCase()}; needs stronger evidence)</span>}</span>;
}

function Item({ i, subject, role }: { i: WorkItem; subject: string; role: string }) {
  const back = `/assess/${subject}#${anchor(i.key)}`;
  const locked = i.technical && role !== "technical_reviewer";
  const action = i.source === "control" ? recordControl : i.source === "sector" ? recordSectorResult : recordObligation;
  return (
    <div id={anchor(i.key)} className={`workitem ${!i.recorded ? "todo" : i.gapKey ? (i.advisory ? "advisory" : "gap") : "ok"}`}>
      <div className="wi-head">
        <div>
          <strong>{i.source === "sector" ? `${i.regulator} · ${i.id}` : `${i.title}`}</strong>
          {i.source !== "sector" && <span className="muted"> ({i.id})</span>}
          {i.advisory && <span className="muted"> · advisory (draft or recommendation)</span>}
          <div className="small muted">{i.reference}</div>
        </div>
        <div className="wi-status">
          <StatusLine i={i} />
          {i.gapKey && <div><a href={`/gaps#${i.gapKey}`} className={i.advisory ? "muted small" : `band-${i.band} small`}>{i.advisory ? "Advisory gap" : `${i.band} gap`}</a></div>}
        </div>
      </div>
      {i.source === "sector" && <p className="small" style={{ margin: "6px 0" }}>{i.title}</p>}
      {i.naReason && <p className="small muted" style={{ margin: "4px 0" }}>Ruled out here: {i.naReason}</p>}
      {i.hints.map((h) => <div key={h} className="hint small">From the register: {h}</div>)}
      {i.note && <div className="note">Unsettled: {i.note} <a href={`/questions?link=${i.id}`}>Raise as an open question</a></div>}
      <details open={!i.recorded}>
        <summary className="small">How to test and what proves it</summary>
        <div className="small wi-guide">
          {i.test && <p><strong>Test:</strong> {i.test}</p>}
          <p><strong>Evidence:</strong> {i.evidenceStandard || <span className="muted">Not given</span>}</p>
        </div>
      </details>
      {(i.finding || i.evidence.length > 0) && (
        <div className="recorded small">
          {i.finding && <div><strong>Finding:</strong> {i.finding}</div>}
          {i.evidence.length > 0 && <div style={{ marginTop: i.finding ? 4 : 0 }}><strong>Evidence</strong>{i.evidence.map((ev) => <EvidenceLine key={ev.id} ev={ev} back={back} />)}</div>}
        </div>
      )}
      {i.recorded && i.evidence.length === 0 && i.status !== "not_applicable" && <div className="small band-High" style={{ margin: "4px 0" }}>No evidence recorded yet, so the result is capped (G.1). Add where the evidence is or what it shows.</div>}
      {locked ? (
        <p className="small muted" style={{ margin: "8px 0 0" }}>Recorded by the engagement's technical reviewer.</p>
      ) : (
        <form action={action} className="wi-form">
          <input type="hidden" name="back" value={back} />
          {i.source === "dpdpa" && <><input type="hidden" name="obligationId" value={i.id} /><input type="hidden" name="activityId" value={subject} /></>}
          {i.source === "sector" && <><input type="hidden" name="ruleId" value={i.id} /><input type="hidden" name="subject" value={subject} /></>}
          {i.source === "control" && <><input type="hidden" name="controlId" value={i.id} /><input type="hidden" name="systemId" value={subject} /></>}
          {i.source === "control" ? (
            <select name="score" defaultValue={i.recordedScore ?? 0} aria-label="Score">{SCORE.map((l, n) => <option key={n} value={n}>{l}</option>)}</select>
          ) : (
            <select name="status" defaultValue={i.status ?? "not_met"} aria-label="Result">
              <option value="met">Met</option><option value="partial">Partially met</option>
              <option value="not_met">Not met</option><option value="unknown">Unknown</option>
              {i.allowsNotApplicable && <option value="not_applicable">Doesn't apply here</option>}
            </select>
          )}
          <select name="evTier" defaultValue={String(i.evidence.at(-1)?.tier ?? 1)} aria-label="Evidence tier">
            <option value="1">Tier 1 system record</option><option value="2">Tier 2 signed document</option>
            <option value="3">Tier 3 walkthrough</option><option value="4">Tier 4 client statement</option>
          </select>
          <input name="evLocation" placeholder={i.evidence.length ? "Add more evidence: where it is" : "Where the evidence is"} size={22} />
          <input name="evShows" placeholder="What it shows" size={16} />
          <input name="note" placeholder="Finding: what you saw, what needs fixing" size={34} defaultValue={i.finding} />
          <FileField />
          {i.allowsNotApplicable && <input name="naReason" placeholder="Reason, if it doesn't apply" size={18} defaultValue={i.naReason} />}
          <button type="submit">{i.recorded ? "Update" : "Record"}</button>
        </form>
      )}
      {!locked && i.recorded && (
        <form action={clearResult} className="small" style={{ marginTop: 4 }}>
          <input type="hidden" name="kind" value={i.source} /><input type="hidden" name="id" value={i.id} />
          <input type="hidden" name="subject" value={subject} /><input type="hidden" name="back" value={back} />
          <button className="link" type="submit" title="Back to untested, removing its evidence and finding (logged)">Clear this result</button>
        </form>
      )}
    </div>
  );
}

export default async function Workspace({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ error?: string }> }) {
  const { subject: id } = await params;
  const sp = await searchParams;
  const role = await currentRole();
  const { subject, items, next, prev, e, assessError } = await workspaceView(id);
  if (assessError) return <><h1>Assessment</h1><div className="notice error">{assessError}</div></>;
  if (!subject) notFound();
  const reg = e.register;
  const groups = [
    ["DPDPA obligations", items.filter((i) => i.source === "dpdpa")],
    ["Sector rules", items.filter((i) => i.source === "sector")],
    ["Technical controls", items.filter((i) => i.source === "control")],
  ] as const;
  const recorded = items.filter((i) => i.recorded).length;
  const gaps = items.filter((i) => i.gapKey && !i.advisory).length;
  const act = reg.activities.find((a) => a.id === id);
  const sys = reg.systems.find((s) => s.id === id);
  const facts = act ? activityFacts(reg, id) : undefined;

  return (
    <>
      <p className="small"><a href="/assess">← Assessment</a></p>
      <h1>{subject.name}{id !== ENTITY && <span className="muted" style={{ fontWeight: 400 }}> · {id}</span>}</h1>
      <div className="panel subject-head">
        <div className="facts">
          {id === ENTITY && (
            <div className="wide"><span className="k">Scope</span><span className="v">Duties run once for {e.client} as a whole. Everything recorded here covers every activity and system.</span></div>
          )}
          {act && facts && (<>
            <div><span className="k">Lawful basis</span><span className="v">{basisLabel(act.lawfulBasis)}</span></div>
            <div><span className="k">Data principals</span><span className="v">{act.dataPrincipalCategories.join(", ") || "—"}</span></div>
            <div><span className="k">Owner</span><span className="v">{act.owner || "—"}</span></div>
            <div><span className="k">Systems</span><span className="v">{facts.systems.join(", ") || "—"}</span></div>
            <div><span className="k">Data, from its flows</span><span className="v">{facts.dataCategories.join(", ") || "—"}</span></div>
            <div className="wide">
              <span className="k">Flows</span>
              <span className="v">{facts.flows.length ? facts.flows.map((f, n) => <span key={f.id}>{n > 0 && "; "}<a href={`/register/flow/${f.id}`}>{f.name ?? f.id}</a></span>) : "none yet"}</span>
            </div>
          </>)}
          {sys && (<>
            <div><span className="k">Holds</span><span className="v">{sys.dataClassification?.join(", ") || "not confirmed"}</span></div>
            <div><span className="k">Regions</span><span className="v">primary {sys.hostingRegion ?? "—"}, backup {sys.backupRegion ?? "—"}, replicas {sys.replicaRegions?.join(", ") || "—"}</span></div>
            <div className="wide">
              <span className="k">Used by</span>
              <span className="v">{reg.flows.filter((f) => f.systems.includes(id)).map((f) => f.name ?? f.id).join("; ") || "no flows"}</span>
            </div>
          </>)}
        </div>
        <div className="subject-meter">
          <div>
            <span className="n">{recorded}<span className="of">/{items.length}</span></span>
            <span className="l">tests recorded</span>
          </div>
          <div className="bar" aria-hidden="true"><div style={{ width: `${items.length ? Math.round((recorded / items.length) * 100) : 0}%` }} className={recorded === items.length && items.length > 0 ? "full" : ""} /></div>
          <div className="small muted">{gaps} gap{gaps === 1 ? "" : "s"}{sys && role !== "technical_reviewer" ? "; the technical reviewer records here" : ""}</div>
        </div>
      </div>
      {sp.error && <div className="notice error">{sp.error}</div>}

      {groups.map(([label, list]) => list.length > 0 && (
        <section key={label}>
          <h2>{label} <span className="muted small">{list.filter((i) => i.recorded).length} of {list.length} recorded</span></h2>
          {list.map((i) => <Item key={i.key} i={i} subject={id} role={role} />)}
        </section>
      ))}
      {items.length === 0 && <div className="empty">Nothing applies here on the current register and scoping.</div>}

      <div className="wsnav">
        {prev ? <a href={`/assess/${prev.id}`}>← {prev.name}</a> : <span />}
        <a href="/assess">All subjects</a>
        {next ? <a className="button" href={`/assess/${next.id}`}>Next: {next.name} →</a> : <a className="button" href="/gaps">Go to the gap register →</a>}
      </div>
    </>
  );
}
