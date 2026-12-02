import { siloView } from "../../lib/view";

const STATUS: Record<string, string> = { met: "met", partial: "partially met", not_met: "not met", unknown: "unknown", untested: "not tested" };

export default async function Silos() {
  const { silos, e, lib, assessError } = await siloView();
  if (assessError) return <><h1>Silo view</h1><div className="notice error">{assessError}</div></>;
  const actName = (id: string) => e.register.activities.find((a) => a.id === id)?.name ?? id;

  return (
    <>
      <h1>Silo view</h1>
      <p className="lead">
        What each department touches and must act on: the activities and flows it runs, the obligations that attach to them, and the gaps on its systems.
        Silos come from scoping (B15) and from the register. <a href="/guide#silos">How to read this</a>
      </p>
      <div className="notice ok small">
        Every silo also supports the company-wide duties, run centrally: breach reporting (OB-07), routing rights requests (OB-09) and grievances (OB-10), and the contact point (OB-17). See the <a href="/obligations">obligations view</a> for their status.
      </div>

      {silos.length === 0 && <div className="empty">No silos yet. Answer B15 in scoping or add flows to the register.</div>}
      {silos.map((s) => {
        const byActivity = s.activities.map((a) => ({ a, obs: s.obligations.filter((o) => o.activityId === a) }));
        const open = s.obligations.filter((o) => o.status !== "met").length;
        return (
          <section key={s.silo} className="panel" style={{ marginBottom: 14 }}>
            <h2 style={{ marginTop: 0, textTransform: "capitalize" }}>{s.silo}</h2>
            <p className="small muted" style={{ marginTop: -6 }}>
              {s.activities.length} activit{s.activities.length === 1 ? "y" : "ies"} · {s.flows.length} flow{s.flows.length === 1 ? "" : "s"}
              {" "}· {open} obligation test{open === 1 ? "" : "s"} not met or not yet tested · {s.gaps.length} gap{s.gaps.length === 1 ? "" : "s"}
              {s.touchpoints && " · receives rights requests or grievances directly"}
            </p>
            {s.activities.length === 0 && <p className="muted small">No activities or flows mapped to this silo yet.</p>}
            {byActivity.map(({ a, obs }) => (
              <div key={a} style={{ marginBottom: 10 }}>
                <strong>{a}</strong> {actName(a)}
                <ul className="small oblist">
                  {obs.map((o) => (
                    <li key={o.ob.id} title={lib.obligations.get(o.ob.id)?.provision}>
                      {o.ob.id} {o.ob.name} <span className={`st st-${o.status}`}>{STATUS[o.status]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {s.gaps.length > 0 && (
              <details><summary className="small">Gaps on this silo's activities and systems</summary>
                <ul className="small">{s.gaps.map((g) => <li key={g.key}><a href={`/gaps#${g.key}`} className={`band-${g.band}`}>{g.band}</a> {g.finding}</li>)}</ul>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
