import { newEngagement, switchEngagement } from "../lib/actions";
import { currentActor, currentEngagementId, DEMO_ID, ROLE_LABEL, visibleTo } from "../lib/store";
import { viewFor } from "../lib/view";
import { stages } from "../lib/progress";

const STAGES = [["setup", "Set up"], ["map", "Map"], ["assess", "Assess"], ["results", "Results"]] as const;

export default async function Home() {
  const actor = await currentActor();
  const current = await currentEngagementId();
  const all = visibleTo(actor.person).filter((s) => !s.archived);
  const cards = all.map((s) => {
    const v = viewFor(s);
    const gaps = v.assessment?.gaps.filter((g) => !g.advisory) ?? [];
    const member = s.engagement.members?.find((m) => m.personId === actor.person.id);
    const files = s.engagement.evidence.filter((x) => x.file).length;
    const cov = v.assessment?.coverage ?? { tested: 0, total: 0 };
    return {
      s, files, st: stages(v), cov,
      critical: gaps.filter((g) => g.band === "Critical").length,
      high: gaps.filter((g) => g.band === "High").length,
      total: gaps.length, roles: member?.roles ?? [],
    };
  });

  return (
    <>
      <h1>Everything TMT&apos;s DPDPA Playbook</h1>
      <p className="lead">
        Map each client&apos;s personal data, test it against the DPDP Act, the Rules and sector regulations, and turn what you find into a scored gap register.
        You&apos;re working as <strong>{actor.person.name}</strong>. Pick an engagement to carry on, or start a new one.
      </p>
      <div className="notice warn">
        This tool helps you organise and score a DPDPA assessment. It is not legal advice, and its rule library can be incomplete or out of date:
        check each rule against its source before relying on a result. Rules no one has verified yet are left out unless you include them on the Sector rules page.
      </div>

      <h2>Your engagements</h2>
      <div className="home-cards">
        {cards.map(({ s, files, st, cov, critical, high, total, roles }) => {
          const e = s.engagement;
          const pct = cov.total ? Math.round((cov.tested / cov.total) * 100) : 0;
          return (
            <div key={e.id} className={`panel home-card${e.id === current ? " current" : ""}`}>
              <div>
                <h3>{e.client}</h3>
                <div className="meta">
                  {e.id} · library v{e.libraryVersion}
                  {roles.length > 0 ? ` · you: ${roles.map((r) => ROLE_LABEL[r].toLowerCase()).join(", ")}` : e.id === DEMO_ID ? " · demo" : " · viewing as admin"}
                </div>
              </div>
              <div className="stages">
                {STAGES.map(([k, label]) => (
                  <div key={k} title={st[k].note}>
                    <span className={`stage-${st[k].state}`}>{st[k].state === "done" ? "✓" : st[k].state === "doing" ? "●" : "○"}</span> {label}
                  </div>
                ))}
              </div>
              <div className="bar" aria-hidden="true"><div style={{ width: `${pct}%` }} className={pct === 100 ? "full" : ""} /></div>
              <div className="bands">
                {total === 0 ? <span className="muted">No gaps yet</span> : <>
                  {total} gap{total === 1 ? "" : "s"}
                  {critical > 0 && <> · <span className="band-Critical">{critical} critical</span></>}
                  {high > 0 && <> · <span className="band-High">{high} high</span></>}
                </>}
                {files > 0 && <span className="muted"> · {files} evidence file{files === 1 ? "" : "s"} held</span>}
              </div>
              <form action={switchEngagement}>
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="to" value="/dashboard" />
                <button type="submit" className={e.id === current ? "" : "ghost"}>{e.id === current ? "Continue" : "Open"}</button>
              </form>
            </div>
          );
        })}
        <form action={newEngagement} className="panel home-card">
          <h3>New engagement</h3>
          <input name="client" required placeholder="Client name" aria-label="Client name" />
          <p className="muted small" style={{ margin: 0 }}>You become its partner. It starts on the current library.</p>
          <button type="submit">Create</button>
        </form>
      </div>

      <h2>Get going</h2>
      <div className="home-links">
        <a className="panel" href="/start"><strong>Start here</strong><span className="muted small">The whole process in plain English, with every term explained.</span></a>
        <a className="panel" href="/guide"><strong>How to read this</strong><span className="muted small">What each page, score and colour means.</span></a>
        <a className="panel" href="/team"><strong>Team and roles</strong><span className="muted small">Who can do what. Admins add people here.</span></a>
        <a className="panel" href="/changes"><strong>What&apos;s new</strong><span className="muted small">Every change to the tool, version by version.</span></a>
      </div>
    </>
  );
}
