import { addPerson, clearAll, updatePerson } from "../../lib/actions";
import { currentPerson, listEngagements, memberOf, readTeam, ROLE_LABEL } from "../../lib/store";
import type { Role } from "../../src/types";

// What each role may do. Fixed by the playbook, so every engagement is run to the same standard.
const PERMISSIONS: [string, Role[]][] = [
  ["Edit the client profile and scoping", ["partner", "associate", "engagement_manager", "technical_reviewer"]],
  ["Add and edit activities, flows and counterparties", ["partner", "associate", "engagement_manager", "technical_reviewer"]],
  ["Add and edit systems, confirm what data they hold", ["technical_reviewer"]],
  ["Delete register records", ["partner", "associate", "engagement_manager", "technical_reviewer"]],
  ["Record DPDPA obligation and sector rule results", ["partner", "associate", "engagement_manager", "technical_reviewer"]],
  ["Score technical controls and system-level sector rules", ["technical_reviewer"]],
  ["Remove evidence for technical tests", ["technical_reviewer"]],
  ["Set impact escalators on gaps", ["partner", "associate", "engagement_manager", "technical_reviewer"]],
  ["Raise and edit open questions", ["partner", "associate", "engagement_manager", "technical_reviewer", "client_lead"]],
  ["Resolve legal interpretation questions", ["partner"]],
  ["Move the engagement to a new rule library", ["partner"]],
  ["Add or remove people on the engagement", ["partner"]],
  ["Archive or restore the engagement", ["partner", "engagement_manager"]],
  ["Delete an archived engagement", ["partner"]],
];
const ROLES: Role[] = ["partner", "engagement_manager", "associate", "technical_reviewer", "client_lead"];

export default async function Team({ searchParams }: { searchParams: Promise<{ error?: string; cleared?: string; by?: string; team?: string }> }) {
  const sp = await searchParams;
  const me = await currentPerson();
  const team = readTeam();
  const engagements = listEngagements();
  const rolesOf = (id: string) => engagements.flatMap((s) => {
    const m = memberOf(s.engagement, id);
    return m ? [`${s.engagement.client}: ${m.roles.map((r) => ROLE_LABEL[r].toLowerCase()).join(", ")}`] : [];
  });

  return (
    <>
      <h1>Team</h1>
      <p className="lead">
        Everyone who works on engagements. People are given roles per engagement, on each client's profile, so someone can be partner on one client and technical reviewer on another.
        Admins manage this list and can open every engagement.
      </p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {sp.cleared && <div className="notice ok">All engagement data{sp.team ? " and the team" : ""} cleared by {sp.by}. Everything was moved to <code>{sp.cleared}</code> in the app folder; delete that folder once you're sure. A fresh demo has been created.</div>}
      {!me.isAdmin && <div className="notice warn">You can see the team, but only an admin can change it.</div>}
      <div className="notice warn small">There is no sign-in yet: anyone using this computer can choose any name in "Working as". That's fine on one laptop. Before several people use the tool, it needs to run on a server with sign-in.</div>

      <h2>People</h2>
      <div className="tablewrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th style={{ width: 80 }}>Admin</th><th style={{ width: 80 }}>Active</th><th>Engagements</th>{me.isAdmin && <th style={{ width: 90 }}></th>}</tr></thead>
        <tbody>{team.map((p) => (
          <tr key={p.id} id={p.id} className={p.active ? "" : "dim"}>
            {me.isAdmin ? (
              <>
                <td colSpan={4}>
                  <form action={updatePerson} className="inline" id={`f-${p.id}`}>
                    <input type="hidden" name="id" value={p.id} />
                    <input name="name" defaultValue={p.name} size={22} required />
                    <input name="email" defaultValue={p.email} size={24} placeholder="email (optional)" />
                    <label className="inline small"><input type="checkbox" name="isAdmin" defaultChecked={p.isAdmin} /> admin</label>
                    <label className="inline small"><input type="checkbox" name="active" defaultChecked={p.active} /> active</label>
                  </form>
                </td>
                <td className="small">{rolesOf(p.id).join("; ") || <span className="muted">none</span>}</td>
                <td><button className="ghost" type="submit" form={`f-${p.id}`}>Save</button></td>
              </>
            ) : (
              <>
                <td>{p.name}</td><td>{p.email ?? "—"}</td><td>{p.isAdmin ? "Yes" : ""}</td><td>{p.active ? "Yes" : "No"}</td>
                <td className="small">{rolesOf(p.id).join("; ") || <span className="muted">none</span>}</td>
              </>
            )}
          </tr>
        ))}</tbody>
      </table></div>
      <p className="muted small">People are deactivated rather than deleted, so the change log keeps their name.</p>

      {me.isAdmin && <>
        <h2>Add a person</h2>
        <form action={addPerson} className="panel inline">
          <input name="name" placeholder="Full name" size={26} required />
          <input name="email" placeholder="Email (optional)" size={28} />
          <label className="inline small"><input type="checkbox" name="isAdmin" /> admin</label>
          <button type="submit">Add</button>
        </form>
      </>}

      <h2>What each role can do</h2>
      <p className="muted small" style={{ marginTop: -4 }}>Fixed by the playbook, so every engagement is run to the same standard. Admins decide who holds each role; someone can hold more than one role on an engagement.</p>
      <div className="tablewrap"><table className="perm">
        <thead><tr><th>Action</th>{ROLES.map((r) => <th key={r} className="c">{ROLE_LABEL[r]}</th>)}</tr></thead>
        <tbody>{PERMISSIONS.map(([action, allowed]) => (
          <tr key={action}><td>{action}</td>{ROLES.map((r) => <td key={r} className="c">{allowed.includes(r) ? "✓" : ""}</td>)}</tr>
        ))}</tbody>
      </table></div>
      <p className="muted small">Viewing is open to everyone on an engagement. People not on an engagement can't open it, except admins, who can view it but not change it until they add themselves. The demo engagement is a sandbox everyone can view.</p>

      {me.isAdmin && <>
        <h2 id="danger">Clear all data</h2>
        <form action={clearAll} className="panel danger-zone">
          <p style={{ marginTop: 0 }}>
            Removes <strong>every engagement</strong>: all clients, registers, results, evidence references, open questions and change logs. The demo is recreated fresh.
            The team list is kept unless you tick the box below.
          </p>
          <p className="small muted">Nothing is erased straight away: the files are moved to a dated folder inside <code>data/_cleared</code> in the app folder, so a mistake can be undone by moving them back. To remove the data for good, delete that folder afterwards.</p>
          <div className="form-row"><label>Also reset the team</label><label className="inline small" style={{ paddingTop: 6 }}><input type="checkbox" name="resetTeam" /> Go back to the starting team list (you'll be signed in as the default admin)</label></div>
          <div className="form-row"><label>Type CLEAR ALL DATA</label><input name="confirm" required autoComplete="off" size={22} placeholder="CLEAR ALL DATA" /></div>
          <button className="danger" type="submit">Clear all data</button>
        </form>
      </>}
    </>
  );
}
