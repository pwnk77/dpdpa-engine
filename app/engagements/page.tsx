import { archiveEngagement, deleteEngagement, newEngagement, restoreEngagement, switchEngagement, upgradeLibrary } from "../../lib/actions";
import { changesSince, CURRENT_LIBRARY, currentPerson, DEMO_ID, readStore, visibleTo } from "../../lib/store";

export default async function Engagements({ searchParams }: { searchParams: Promise<{ error?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const current = (await readStore()).engagement;
  const everything = visibleTo(await currentPerson());
  const all = everything.filter((s) => !s.archived);
  const archived = everything.filter((s) => s.archived);

  return (
    <>
      <h1>Engagements</h1>
      <p className="lead">Each client is a separate engagement with its own register, results and change log, pinned to the library version it started on.</p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {sp.deleted && <div className="notice ok">Engagement deleted. Its file was moved to data/engagements/_deleted, so it can be recovered by hand if needed.</div>}

      <div className="tablewrap"><table>
        <thead><tr><th>Client</th><th>ID</th><th>Library</th><th className="num">Activities</th><th className="num">Flows</th><th className="num">Systems</th><th>Created</th><th>Last change</th><th></th></tr></thead>
        <tbody>{all.map((s) => {
          const e = s.engagement;
          const last = s.log[s.log.length - 1];
          return (
            <tr key={e.id}>
              <td><strong>{e.client}</strong>{e.id === current.id && <span className="muted"> (open)</span>}</td>
              <td>{e.id}</td><td>v{e.libraryVersion}</td>
              <td className="num">{e.register.activities.length}</td><td className="num">{e.register.flows.length}</td><td className="num">{e.register.systems.length}</td>
              <td className="small">{s.createdAt.slice(0, 10)}</td>
              <td className="small">{last ? `${last.at.slice(0, 16).replace("T", " ")} · ${last.action} ${last.target}` : "—"}</td>
              <td className="inline">
                {e.id !== current.id && <form action={switchEngagement}><input type="hidden" name="id" value={e.id} /><button className="ghost" type="submit">Open</button></form>}
                <form action={archiveEngagement}><input type="hidden" name="id" value={e.id} /><button className="ghost" type="submit">Archive</button></form>
              </td>
            </tr>
          );
        })}</tbody>
      </table></div>

      {current.libraryVersion !== CURRENT_LIBRARY && (
        <form action={upgradeLibrary} className="panel" style={{ marginTop: 16 }}>
          <strong>{current.client} is on library v{current.libraryVersion}.</strong> What moving to v{CURRENT_LIBRARY} brings: {changesSince(current.libraryVersion)}.
          Results recorded so far carry over; new rules start untested, and scoping asks any new questions.
          <div className="actions-row"><button type="submit">Move to v{CURRENT_LIBRARY}</button><span className="muted small">Partner only. Recorded in the change log.</span></div>
        </form>
      )}

      <div className="grid2">
        <div>
          <h2>Start a new engagement</h2>
          <form action={newEngagement} className="panel">
            <div className="form-row"><label>Client name</label><input name="client" required size={34} placeholder="Legal name of the client" /></div>
            <p className="muted small">Starts with an empty register on the current library version. You'll go straight to scoping.</p>
            <button type="submit">Create engagement</button>
          </form>
        </div>
        <div>
          <h2>Client details</h2>
          <div className="panel">
            <p style={{ marginTop: 0 }}>The name, legal details, DPO and engagement team for {current.client} are on the <a href="/profile">client profile</a>.</p>
            {current.id === DEMO_ID && <p className="muted small">This is the demo. Resetting demo data restores the original details.</p>}
          </div>
        </div>
      </div>

      {archived.length > 0 && <>
        <h2>Archived</h2>
        <p className="muted small" style={{ marginTop: -4 }}>Hidden from the sidebar. Restore one to work on it again.</p>
        <div className="tablewrap"><table>
          <thead><tr><th>Client</th><th>ID</th><th>Last change</th><th style={{ width: 380 }}></th></tr></thead>
          <tbody>{archived.map((s) => {
            const last = s.log[s.log.length - 1];
            return (
              <tr key={s.engagement.id} className="dim">
                <td>{s.engagement.client}</td><td>{s.engagement.id}</td>
                <td className="small">{last ? `${last.at.slice(0, 16).replace("T", " ")} · ${last.action}` : "—"}</td>
                <td className="inline">
                  <form action={restoreEngagement}><input type="hidden" name="id" value={s.engagement.id} /><button className="ghost" type="submit">Restore</button></form>
                  {s.engagement.id !== DEMO_ID && (
                    <form action={deleteEngagement} className="inline">
                      <input type="hidden" name="id" value={s.engagement.id} />
                      <label className="inline small"><input type="checkbox" name="confirm" value="yes" required /> delete for good</label>
                      <button className="danger" type="submit">Delete</button>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <p className="muted small">Only archived engagements can be deleted, and only by the partner. A deleted engagement's file is moved to data/engagements/_deleted rather than erased.</p>
      </>}
    </>
  );
}
