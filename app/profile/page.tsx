import { addMember, removeMemberRole, saveProfile } from "../../lib/actions";
import { currentActor, readStore, readTeam, ROLE_LABEL } from "../../lib/store";
import type { Role } from "../../src/types";

const ROLE_ORDER: Role[] = ["partner", "engagement_manager", "associate", "technical_reviewer", "client_lead"];

const SECTORS = ["", "Retail and e-commerce", "Banking and payments", "Insurance", "Securities", "Healthcare", "Education", "Telecom", "Gaming", "Logistics", "B2B SaaS", "Manufacturing", "Other"];

export default async function Profile({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const sp = await searchParams;
  const s = await readStore();
  const e = s.engagement;
  const p = e.profile ?? {};
  const created = s.log.find((x) => x.action === "Created");
  const actor = await currentActor();
  const team = readTeam();
  const canManage = actor.person.isAdmin || actor.roles.includes("partner");
  const members = (e.members ?? []).map((m) => ({ ...m, person: team.find((p) => p.id === m.personId) }));

  return (
    <>
      <h1>Client profile</h1>
      <p className="lead">Who the client is and who is running the engagement. Every change is recorded in the change log. Scoping (Part B) holds the facts that drive the assessment; this page holds the details.</p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {sp.saved && <div className="notice ok">Profile saved.</div>}

      <form action={saveProfile} className="panel">
        <h2 style={{ marginTop: 0 }}>The client</h2>
        <div className="form-row"><label>Display name</label><div><input name="client" required size={44} defaultValue={e.client} /><div className="muted small">Shown in the sidebar and on every page.</div></div></div>
        <div className="form-row"><label>Legal name</label><input name="legalName" size={44} defaultValue={p.legalName} placeholder="As registered" /></div>
        <div className="form-row"><label>CIN</label><input name="cin" size={28} defaultValue={p.cin} placeholder="Corporate identity number" /></div>
        <div className="form-row"><label>Registered address</label><textarea name="registeredAddress" rows={2} cols={60} defaultValue={p.registeredAddress} /></div>
        <div className="form-row"><label>Sector</label>
          <div><select name="sector" defaultValue={p.sector ?? ""}>{SECTORS.map((x) => <option key={x} value={x}>{x || "Not set"}</option>)}</select>
            <div className="muted small">For reference. Sector rules switch on from the licences in scoping (B17), not from this field.</div></div></div>
        <div className="form-row"><label>DPO or contact person</label><input name="dpoName" size={34} defaultValue={p.dpoName} placeholder="The person who answers data principals (s. 8(9))" /></div>
        <div className="form-row"><label>Their email</label><input name="dpoEmail" type="email" size={34} defaultValue={p.dpoEmail} /></div>

        <h2>The engagement</h2>
        <div className="form-row"><label>Engagement partner</label><input name="partner" size={34} defaultValue={p.partner} /></div>
        <div className="form-row"><label>Client project lead</label><input name="clientLead" size={34} defaultValue={p.clientLead} /></div>
        <div className="form-row"><label>Start date</label><input name="startDate" type="date" defaultValue={p.startDate} /></div>
        <div className="form-row"><label>Target date</label><input name="targetDate" type="date" defaultValue={p.targetDate} /></div>
        <div className="form-row"><label>Notes</label><textarea name="notes" rows={3} cols={60} defaultValue={p.notes} /></div>
        <div className="form-row"><label>Reference</label><div className="muted small" style={{ paddingTop: 6 }}>{e.id} · library v{e.libraryVersion}{created && ` · created ${created.at.slice(0, 10)}`}</div></div>
        <button type="submit">Save profile</button>
      </form>

      <h2 id="team">Engagement team</h2>
      <p className="muted small" style={{ marginTop: -4 }}>Who works on {e.client}, and in which role. Only people listed here can make changes. Someone can hold more than one role and switch between them in the sidebar. See <a href="/team">what each role can do</a>.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Person</th><th>Roles on this engagement</th></tr></thead>
        <tbody>{members.length === 0 ? <tr><td colSpan={2} className="muted">Nobody yet.</td></tr> : members.map((m) => (
          <tr key={m.personId}>
            <td>{m.person?.name ?? m.personId}{m.person && !m.person.active && <span className="muted"> (inactive)</span>}</td>
            <td className="inline">{m.roles.map((r) => (
              <span key={r} className="inline small">
                {ROLE_LABEL[r]}
                {canManage && (
                  <form action={removeMemberRole} style={{ display: "inline" }}>
                    <input type="hidden" name="personId" value={m.personId} />
                    <input type="hidden" name="role" value={r} />
                    <button className="link" type="submit" title={`Remove ${ROLE_LABEL[r].toLowerCase()} role`}>remove</button>
                  </form>
                )}
              </span>
            ))}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {canManage ? (
        <form action={addMember} className="panel inline" style={{ marginTop: 10 }}>
          <select name="personId" required defaultValue="">
            <option value="" disabled>Choose a person</option>
            {team.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="small">as</span>
          <select name="role" defaultValue="associate">{ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
          <button type="submit">Add to team</button>
          <span className="muted small">Someone not listed? An admin adds them on the <a href="/team">Team</a> page first.</span>
        </form>
      ) : <p className="muted small">Only an admin or this engagement's partner can change the team.</p>}
    </>
  );
}
