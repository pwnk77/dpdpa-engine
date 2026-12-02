import { readStore } from "../../lib/store";

export default async function ChangeLog() {
  const s = await readStore();
  const entries = [...s.log].reverse();
  return (
    <>
      <h1>Change log</h1>
      <p className="lead">Every change to {s.engagement.client}'s data, newest first, with the role that made it. The app only ever adds to this log. Changes to the tool itself are in the <a href="/changes">version history</a>.</p>
      <div className="tablewrap"><table>
        <thead><tr><th style={{ width: 150 }}>When (UTC)</th><th style={{ width: 170 }}>Who</th><th style={{ width: 140 }}>Action</th><th style={{ width: 160 }}>Record</th><th>Detail</th></tr></thead>
        <tbody>{entries.map((x, i) => (
          <tr key={i}>
            <td className="small">{x.at.slice(0, 19).replace("T", " ")}</td>
            <td>{x.who ? <>{x.who}<div className="muted small">{x.by.replace("_", " ")}</div></> : x.by.replace("_", " ")}</td><td>{x.action}</td><td>{x.target}</td>
            <td className="small" style={{ wordBreak: "break-word" }}>{x.detail ?? ""}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
