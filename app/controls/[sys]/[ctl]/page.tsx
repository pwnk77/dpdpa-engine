import { notFound } from "next/navigation";
import { recordControl } from "../../../../lib/actions";
import { currentRole } from "../../../../lib/store";
import { controlGrid } from "../../../../lib/view";
import { EvidenceLine } from "../../../components/EvidenceLine";
import { FileField } from "../../../components/FileField";

const SCORES = [
  [0, "0 Absent: no artefact after a documented request"],
  [1, "1 Ad hoc: informal, no record"],
  [2, "2 Documented: procedure or setting exists, gaps in coverage"],
  [3, "3 Operating: across all systems in scope, records produced"],
  [4, "4 Monitored: failures detected, alerted and closed"],
] as const;

export default async function ControlDetail({ params, searchParams }: {
  params: Promise<{ sys: string; ctl: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { sys: sysId, ctl: ctlId } = await params;
  const sp = await searchParams;
  const role = await currentRole();
  const { rows, lib, e } = await controlGrid();
  const row = rows.find((r) => r.sys.id === sysId);
  const control = lib.controls.get(ctlId);
  if (!row || !control) notFound();
  const cell = row.cells[ctlId];
  const result = e.controlResults.find((r) => r.controlId === ctlId && r.systemId === sysId);
  const evidence = e.evidence.filter((x) => result?.evidenceIds.includes(x.id));

  return (
    <>
      <p className="small"><a href="/controls">← Controls</a></p>
      <h1>{control.id} {control.name}</h1>
      <p className="lead">{row.sys.name} ({row.sys.id}). Serves: {control.outcome}.</p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {sp.saved && <div className="notice ok">Score recorded.</div>}
      {role !== "technical_reviewer" && cell.kind !== "na" && (
        <div className="notice warn">You are acting as {role.replace("_", " ")}. Only the technical reviewer can record technical scores (E.1).</div>
      )}

      <div className="grid2">
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Test procedure</h2><p>{control.test}</p>
          <h2>Evidence standard</h2><p>{control.evidence}</p>
        </div>
        <div className="panel">
          {cell.kind === "na" ? <p>This control does not apply to this system on the current register facts.</p> : <>
            <h2 style={{ marginTop: 0 }}>Current</h2>
            <p>
              Target <strong>{cell.target}</strong>.{" "}
              {cell.kind === "scored"
                ? <>Effective score <strong>{cell.score}</strong>{cell.capped && <> (recorded {cell.recorded}, capped by evidence tier)</>}.</>
                : "Not tested."}
            </p>
            {evidence.length > 0 && <div className="small" style={{ marginBottom: 10 }}>{evidence.map((ev) => <EvidenceLine key={ev.id} ev={ev} back={`/controls/${sysId}/${ctlId}`} />)}</div>}
            <h2>Record score</h2>
            <form action={recordControl}>
              <input type="hidden" name="systemId" value={sysId} />
              <input type="hidden" name="controlId" value={ctlId} />
              <div className="form-row"><label>Score</label>
                <select name="score" defaultValue={result?.score ?? 0}>{SCORES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <div className="form-row"><label>Evidence location</label><input name="evLocation" placeholder="File, ticket ID or repository path" size={34} /></div>
              <div className="form-row"><label>Attach a file</label><FileField /></div>
              <div className="form-row"><label>Evidence tier</label>
                <select name="evTier" defaultValue="1">
                  <option value="1">1 System-generated record</option><option value="2">2 Executed document</option>
                  <option value="3">3 Walkthrough observation</option><option value="4">4 Client statement</option>
                </select></div>
              <div className="form-row"><label>What it shows</label><input name="evShows" size={34} /></div>
              <div className="form-row"><label>Limitation</label><input name="evLimitation" size={34} /></div>
              <button type="submit">Record</button>
            </form>
          </>}
        </div>
      </div>
    </>
  );
}
