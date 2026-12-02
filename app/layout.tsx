import "./globals.css";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Suspense, type ReactNode } from "react";
import { ScrollTo } from "./components/ScrollTo";
import { resetDemoAction, setPerson, setRole, switchEngagement } from "../lib/actions";
import { currentActor, DEMO_ID, readTeam, ROLE_LABEL, visibleTo } from "../lib/store";
import { stages } from "../lib/progress";
import { loadView } from "../lib/view";

export const dynamic = "force-dynamic";
const APP_VERSION: string = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")).version;
export const metadata = { title: "Everything TMT's DPDPA Playbook" };

// The sidebar follows the order of an engagement. Each stage shows where it stands.
const GROUPS = [
  { stage: null, label: null, links: [["/", "Home"], ["/dashboard", "Dashboard"], ["/start", "Start here"]] },
  { stage: "setup", label: "1 · Set up", links: [["/profile", "Client profile"], ["/scoping", "Scoping"]] },
  { stage: "map", label: "2 · Map", links: [["/register", "Register"], ["/silos", "Silo view"]] },
  { stage: "assess", label: "3 · Assess", links: [["/assess", "Assessment"], ["/obligations", "Obligations overview"], ["/sector", "Sector rules overview"], ["/controls", "Controls grid"]] },
  { stage: "results", label: "4 · Results", links: [["/workshop", "Scoring workshop"], ["/gaps", "Gap register"], ["/questions", "Open questions"]] },
  { stage: null, label: "Reference", links: [["/log", "Change log"], ["/changes", "Version history"], ["/guide", "How to read this"]] },
] as const;
const MARK = { done: "✓", doing: "●", todo: "○" } as const;

export default async function Layout({ children }: { children: ReactNode }) {
  const view = await loadView();
  const e = view.e;
  const progress = stages(view);
  const actor = await currentActor();
  const all = visibleTo(actor.person);
  const team = readTeam().filter((p) => p.active);
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <aside className="side">
            <a href="/" className="brand">Everything TMT's<br />DPDPA Playbook</a>
            <form action={switchEngagement} className="switch">
              <select name="id" defaultValue={e.id} aria-label="Engagement">
                {all.filter((s) => !s.archived || s.engagement.id === e.id).map((s) => <option key={s.engagement.id} value={s.engagement.id}>{s.engagement.client}{s.archived ? " (archived)" : ""}</option>)}
              </select>
              <button className="ghost" type="submit">Open</button>
            </form>
            <div className="client">{e.id} · library v{e.libraryVersion} · <a href="/engagements">all engagements</a></div>
            <nav>{GROUPS.map((g, i) => (
              <div key={i} className="navgroup">
                {g.label && (
                  <div className="navlabel">
                    {g.label}
                    {g.stage && <span className={`stage stage-${progress[g.stage].state}`} title={progress[g.stage].note}> {MARK[progress[g.stage].state]}</span>}
                  </div>
                )}
                {g.stage && <div className="navnote">{progress[g.stage].note}</div>}
                {g.links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
              </div>
            ))}</nav>
            <div className="working">
              <form action={setPerson}>
                <label htmlFor="person">Working as</label>
                <div className="inline">
                  <select id="person" name="person" defaultValue={actor.person.id}>
                    {team.map((p) => <option key={p.id} value={p.id}>{p.name}{p.isAdmin ? " (admin)" : ""}</option>)}
                  </select>
                  <button className="ghost" type="submit">Set</button>
                </div>
              </form>
              {actor.roles.length > 1 ? (
                <form action={setRole} className="inline" style={{ marginTop: 6 }}>
                  <select name="role" defaultValue={actor.role} aria-label="Role">
                    {actor.roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  <button className="ghost" type="submit">Switch role</button>
                </form>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>
                  {actor.member ? `${ROLE_LABEL[actor.role]} on this engagement` : "Viewing only: not on this engagement's team"}
                </div>
              )}
              {actor.person.isAdmin && <div className="small" style={{ marginTop: 4 }}><a href="/team">Manage the team</a></div>}
            </div>
            <div className="foot">
              <a href="/changes">Version {APP_VERSION}</a> · pilot build. No login yet; the role switch stands in for it.
              <div style={{ marginTop: 6 }}>Not legal advice. Check rules against their source before relying on a result.</div>
              <div style={{ marginTop: 6 }}>Built by Siddharth Aiyar · <a href="https://everything-tmt.in" target="_blank" rel="noopener">Everything TMT</a>. Code AGPL-3.0, content CC BY-NC-SA 4.0.</div>
              {e.id === DEMO_ID && (
                <form action={resetDemoAction} style={{ marginTop: 8 }}><button className="ghost" type="submit">Reset demo data</button></form>
              )}
            </div>
          </aside>
          <main><Suspense fallback={null}><ScrollTo /></Suspense>{children}</main>
        </div>
      </body>
    </html>
  );
}
