import { setIncludeUnverified } from "../../lib/actions";
import { sectorView } from "../../lib/view";
import type { RollupState } from "../../src/views";

const STATE: Record<RollupState, string> = { met: "Met", gap: "Gap", partly_tested: "Partly tested", untested: "Not tested", not_applicable: "Ruled out" };
const TESTED: Record<string, string> = { entity: "Company", activity: "Per activity", system: "Per system" };

export default async function SectorRules() {
  const { rows, e, lib, assessError, assessment } = await sectorView();
  const hidden = assessment?.hiddenUnverified ?? [];
  if (assessError) return <><h1>Sector rules</h1><div className="notice error">{assessError}</div></>;
  const total = lib.sectorRules.size;
  const regulators = [...new Set(rows.map((r) => r.rule.regulator))];
  const active = e.activeOverlays.map((o) => lib.overlays.get(o)).filter((o) => o && o.kind !== "data");
  const unverified = rows.filter((r) => r.freshness !== "verified").length;

  return (
    <>
      <h1>Sector rules</h1>
      <p className="lead">
        {total === 0
          ? <>This engagement is on library v{e.libraryVersion}, which has no sector rules. A partner can move it to the current library from <a href="/engagements">Engagements</a>.</>
          : <>{rows.length} of the library's {total} sector rules apply: the core rules, plus those of {active.length ? active.map((o) => o!.name).join(", ") : "no sector or activity overlay yet"}. Overlays switch on from scoping questions B17 and B18; B19 and activity tags narrow business-specific rules. <a href="/guide#sector">How this works</a></>}
      </p>
      {(hidden.length > 0 || e.includeUnverified) && (
        <form action={setIncludeUnverified} className="notice warn inline">
          <input type="hidden" name="back" value="/sector" /><input type="hidden" name="on" value={e.includeUnverified ? "0" : "1"} />
          {e.includeUnverified
            ? <span>Unverified rules are included in this assessment: they have no "last verified" date, so check their citations before relying on any gap they produce.</span>
            : <span>{hidden.length} rule{hidden.length === 1 ? "" : "s"} left out because no one has verified {hidden.length === 1 ? "it" : "them"} against the source yet ({hidden.join(", ")}).</span>}
          <button className="ghost" type="submit">{e.includeUnverified ? "Leave them out" : "Include them"}</button>
        </form>
      )}
      {unverified > 0 && <div className="notice warn">{unverified} live rule(s) have no "last verified" date or were last checked more than 180 days ago. Check the source text and update the intake sheet.</div>}

      {regulators.map((reg) => (
        <section key={reg}>
          <h2>{reg}</h2>
          <div className="tablewrap"><table>
            <thead><tr><th style={{ width: 100 }}>Rule</th><th>Requirement</th><th style={{ width: 110 }}>Tested</th><th style={{ width: 110 }}>Status</th><th style={{ width: 200 }}>Detail</th><th style={{ width: 120 }}>Gaps</th></tr></thead>
            <tbody>{rows.filter((r) => r.rule.regulator === reg).map((r) => (
              <tr key={r.rule.id}>
                <td><a href={`/sector/${r.rule.id}`}><strong>{r.rule.id}</strong></a></td>
                <td className="small">
                  {r.rule.requirement.length > 220 ? `${r.rule.requirement.slice(0, 219).trimEnd()}…` : r.rule.requirement}
                  <div className="muted">
                    {r.rule.relationship === "tension" ? <span className="band-High">Tension with {r.rule.dpdpa_obligation}</span> : `${r.rule.relationship === "stricter" ? "Stricter than" : "Same as"} ${r.rule.dpdpa_obligation}`}
                    {r.rule.status !== "in_force" && <> · <strong>{r.rule.status === "draft" ? "Draft" : "Recommendation"}: advisory</strong></>}
                    {r.freshness !== "verified" && <> · {r.freshness === "stale" ? "check is over 180 days old" : "not verified"}</>}
                  </div>
                </td>
                <td className="small">{TESTED[r.rule.tested_at]}</td>
                <td><span className={`state state-${r.state}`}>{STATE[r.state]}</span></td>
                <td className="small">{r.summary}{r.notApplicable.length > 0 && <div className="muted">Ruled out for {r.notApplicable.length}</div>}{r.hints > 0 && <div className="muted">{r.hints} register hint(s)</div>}</td>
                <td className="small">{r.gaps.length ? r.gaps.map((g) => <div key={g.key}><a href={`/gaps#${g.key}`} className={g.advisory ? "muted" : `band-${g.band}`}>{g.advisory ? "Advisory" : g.band}</a> {g.subjectId === "ENTITY" ? "company" : g.subjectId}</div>) : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      ))}
    </>
  );
}
