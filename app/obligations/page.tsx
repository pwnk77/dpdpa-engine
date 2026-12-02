import { companyView } from "../../lib/view";
import type { RollupState } from "../../src/views";

const STATE_LABEL: Record<RollupState, string> = {
  met: "Met", gap: "Gap", partly_tested: "Partly tested", untested: "Not tested", not_applicable: "Not applicable",
};

export default async function CompanyObligations() {
  const { rows, e, assessError } = await companyView();
  if (assessError) return <><h1>Obligations</h1><div className="notice error">{assessError}</div></>;
  const applying = rows.filter((r) => r.applies);
  const count = (s: RollupState) => rows.filter((r) => r.state === s).length;

  return (
    <>
      <h1>{e.client}: DPDPA obligations</h1>
      <p className="lead">
        Every obligation in the library, once each. {applying.length} of {rows.length} apply on the current register; the rest show why not, so the whole Act is visibly accounted for.
        Results are recorded on the <a href="/assess">assessment pages</a>, one subject at a time. <a href="/guide#obligations">How to read this</a>
      </p>

      <div className="grid4">
        <div className="panel stat"><div className="n band-Critical">{count("gap")}</div><div className="l">with a gap</div></div>
        <div className="panel stat"><div className="n band-Low">{count("met")}</div><div className="l">met everywhere tested</div></div>
        <div className="panel stat"><div className="n">{count("untested") + count("partly_tested")}</div><div className="l">not fully tested</div></div>
        <div className="panel stat"><div className="n muted">{count("not_applicable")}</div><div className="l">do not apply</div></div>
      </div>

      <h2>All obligations</h2>
      <div className="tablewrap"><table>
        <thead><tr><th style={{ width: 70 }}>ID</th><th>Obligation</th><th style={{ width: 120 }}>Tested</th><th style={{ width: 120 }}>Status</th><th>Detail</th><th style={{ width: 160 }}>Gaps</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.ob.id} className={r.applies ? "" : "dim"}>
            <td><strong>{r.ob.id}</strong></td>
            <td>{r.ob.name}<div className="muted small">{r.ob.provision}</div></td>
            <td className="small">{r.ob.scope === "entity" ? "Once, company-wide" : "Per activity"}</td>
            <td><span className={`state state-${r.state}`}>{STATE_LABEL[r.state]}</span></td>
            <td className="small">
              {r.applies ? r.summary : r.reason}
              {r.applies && r.ob.scope === "activity" && (
                <div style={{ marginTop: 4 }}>Applies to {r.subjects.length === e.register.activities.length ? "every activity" : `${r.subjects.length} of ${e.register.activities.length} activities`}:{" "}
                  {r.subjects.map((id, i) => <span key={id}>{i > 0 && ", "}<a href={`/assess/${id}`}>{id}</a> {e.register.activities.find((x) => x.id === id)?.name}</span>)}
                </div>
              )}
              {r.ob.interpretation_note && <div className="note">Unsettled: {r.ob.interpretation_note}</div>}
              {r.sectorRules.length > 0 && <div className="muted" style={{ marginTop: 4 }}>Sector rules: {r.sectorRules.map((s, i) => <span key={s.id}>{i > 0 && ", "}<a href={`/sector/${s.id}`}>{s.id}</a>{s.relationship === "tension" ? " (tension)" : s.relationship === "stricter" ? " (stricter)" : ""}</span>)}</div>}
            </td>
            <td className="small">{r.gaps.length ? r.gaps.map((g) => <div key={g.key}><a href={`/gaps#${g.key}`} className={`band-${g.band}`}>{g.band}</a> {g.subjectId === "ENTITY" ? "company" : g.subjectId}</div>) : "—"}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
