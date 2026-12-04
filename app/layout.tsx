import "./globals.css";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Suspense, type ReactNode } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { ScrollTo } from "./components/ScrollTo";
import { PageFade, Ring, SideNav, TopBar } from "./components/Chrome";
import { resetDemoAction, setPerson, setRole, switchEngagement } from "../lib/actions";
import { currentActor, DEMO_ID, readTeam, ROLE_LABEL, visibleTo } from "../lib/store";
import { stages } from "../lib/progress";
import { loadView } from "../lib/view";

export const dynamic = "force-dynamic";
const APP_VERSION: string = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")).version;
export const metadata = { title: "Everything TMT's DPDPA Playbook" };

const sans = localFont({
  src: "./fonts/plex-sans-latin.woff2",
  weight: "100 700",
  display: "swap",
  variable: "--font-sans",
  fallback: ["system-ui", "sans-serif"],
});
const serif = localFont({
  src: [
    { path: "./fonts/plex-serif-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plex-serif-600.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-serif",
  fallback: ["Georgia", "serif"],
});

// The sidebar follows the order of an engagement. Each stage shows where it stands.
const GROUPS = [
  { stage: null, label: null, links: [["/", "Home"], ["/dashboard", "Dashboard"], ["/start", "Start here"]] },
  { stage: "setup", label: "Set up", links: [["/profile", "Client profile"], ["/scoping", "Scoping"]] },
  { stage: "map", label: "Map", links: [["/register", "Register"], ["/silos", "Silo view"]] },
  { stage: "assess", label: "Assess", links: [["/assess", "Assessment"], ["/obligations", "Obligations overview"], ["/sector", "Sector rules overview"], ["/controls", "Controls grid"]] },
  { stage: "results", label: "Results", links: [["/workshop", "Scoring workshop"], ["/gaps", "Gap register"], ["/questions", "Open questions"]] },
  { stage: null, label: "Reference", links: [["/log", "Change log"], ["/changes", "Version history"], ["/guide", "How to read this"]] },
] as const;

export default async function Layout({ children }: { children: ReactNode }) {
  const view = await loadView();
  const e = view.e;
  const progress = stages(view);
  const actor = await currentActor();
  const all = visibleTo(actor.person);
  const team = readTeam().filter((p) => p.active);
  const cov = view.assessment?.coverage ?? { tested: 0, total: 0 };
  const pct = cov.total ? Math.round((cov.tested / cov.total) * 100) : 0;

  const groups = GROUPS.map((g) => ({
    label: g.label,
    note: g.stage ? progress[g.stage].note : null,
    state: g.stage ? progress[g.stage].state : null,
    links: g.links.map(([href, label]) => ({ href, label })),
  }));
  const routes = groups.flatMap((g) => g.links.map((l) => ({ ...l, group: g.label })));

  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <body>
        {/* Runs before the first paint so the chosen theme and sidebar width never flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('tmt-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;if(localStorage.getItem('tmt-rail')==='on'){document.documentElement.dataset.rail='on';}}catch(e){document.documentElement.dataset.theme='light';}})();`,
          }}
        />
        <a className="skip" href="#main">Skip to content</a>
        <div className="shell">
          <aside className="side" id="side">
            <Link href="/" className="brand">
              <span className="mark" aria-hidden="true">TMT</span>
              <span className="btext">Everything TMT&apos;s<br />DPDPA Playbook</span>
            </Link>

            <form action={switchEngagement} className="switch">
              <select name="id" defaultValue={e.id} aria-label="Engagement">
                {all.filter((s) => !s.archived || s.engagement.id === e.id).map((s) => <option key={s.engagement.id} value={s.engagement.id}>{s.engagement.client}{s.archived ? " (archived)" : ""}</option>)}
              </select>
              <button className="ghost" type="submit">Open</button>
            </form>
            <div className="client">
              {e.id} · library v{e.libraryVersion}<br />
              <a href="/engagements">All engagements</a>
            </div>

            {cov.total > 0 && <Ring pct={pct} label={`${cov.tested} of ${cov.total}`} />}

            <SideNav groups={groups} />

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
                  <button className="ghost" type="submit">Switch</button>
                </form>
              ) : (
                <div className="small muted" style={{ marginTop: 4 }}>
                  {actor.member ? `${ROLE_LABEL[actor.role]} on this engagement` : "Viewing only: not on this engagement's team"}
                </div>
              )}
              {actor.person.isAdmin && <div className="small" style={{ marginTop: 4 }}><a href="/team">Manage the team</a></div>}
            </div>

            <div className="foot">
              <a href="/changes">Version {APP_VERSION}</a>. Pilot build: no login yet, the role switch stands in for it.
              <div style={{ marginTop: 6 }}>Not legal advice. Check rules against their source before relying on a result.</div>
              <div style={{ marginTop: 6 }}>Built by Siddharth Aiyar · <a href="https://everything-tmt.in" target="_blank" rel="noopener">Everything TMT</a>. Code AGPL-3.0, content CC BY-NC-SA 4.0.</div>
              {e.id === DEMO_ID && (
                <form action={resetDemoAction} style={{ marginTop: 8 }}><button className="ghost" type="submit">Reset demo data</button></form>
              )}
            </div>
          </aside>

          <div className="col">
            <TopBar routes={routes} />
            <main id="main"><Suspense fallback={null}><ScrollTo /></Suspense><PageFade>{children}</PageFade></main>
          </div>
        </div>
      </body>
    </html>
  );
}
