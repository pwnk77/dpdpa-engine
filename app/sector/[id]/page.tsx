import { licenceLabel } from "../../../src/licences";
import { notFound } from "next/navigation";
import { recordSectorResult } from "../../../lib/actions";
import { currentRole } from "../../../lib/store";
import { sectorView } from "../../../lib/view";
import { EvidenceLine } from "../../components/EvidenceLine";
import { FileField } from "../../components/FileField";

const STATUS: Record<string, string> = { met: "met", partial: "partially met", not_met: "not met", unknown: "unknown", not_applicable: "not applicable" };

export default async function SectorRule({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const role = await currentRole();
  const { rows, e, lib, assessment: a } = await sectorView();
  const rule = lib.sectorRules.get(id);
  if (!rule) notFound();
  const row = rows.find((r) => r.rule.id === id);
  const name = (s: string) => s === "ENTITY" ? e.client
    : e.register.activities.find((x) => x.id === s)?.name ?? e.register.systems.find((x) => x.id === s)?.name ?? s;
  const subjects = row ? [...row.subjects, ...row.notApplicable.map((n) => n.subject)] : [];
  const ob = lib.obligations.get(rule.dpdpa_obligation);
  const overlays = rule.overlays.map((o) => o === "core" ? "Core (every engagement)" : lib.overlays.get(o)?.name ?? o);

  return (
    <>
      <p className="small"><a href="/sector">← Sector rules</a></p>
      <h1>{rule.id} · {rule.regulator}</h1>
      <p className="lead">{rule.requirement}</p>
      {sp.error && <div className="notice error">{sp.error}</div>}
      {!row && <div className="notice warn">This rule does not apply to {e.client}: none of its overlays ({overlays.join(", ")}) is active{rule.status === "superseded" ? ", and it is superseded" : ""}.</div>}
      {rule.status !== "in_force" && <div className="notice warn">This rule is a {rule.status === "draft" ? "draft" : "recommendation"}. Gaps against it are advisory and are not counted in risk totals.</div>}
      {rule.relationship === "tension" && <div className="notice warn">This rule pulls against {rule.dpdpa_obligation} ({ob?.name}). Decide which governs and record it as an open question.</div>}

      <div className="grid2">
        <div className="panel small">
          <table className="key"><tbody>
            <tr><th>Applies to</th><td>{rule.applies_to}</td></tr>
            <tr><th>Data it covers</th><td>{rule.data_covered}{rule.new_data_category && <div className="muted">Data category noted in the sheet: {rule.new_data_category}</div>}</td></tr>
            <tr><th>Source</th><td>{rule.instrument}</td></tr>
            <tr><th>Overlay</th><td>{overlays.join("; ")}</td></tr>
            {rule.licences?.length ? <tr><th>Licences</th><td>{rule.licences.map(licenceLabel).join("; ")}{!e.licences && <div className="muted">This client's licences aren't recorded yet (answer scoping question B17), so the rule follows its overlay for now.</div>}</td></tr> : null}
            <tr><th>Status</th><td>{rule.status.replace("_", " ")}{rule.effective_date && `, effective ${rule.effective_date}`}</td></tr>
            <tr><th>Last verified</th><td>{rule.last_verified ?? <span className="band-High">not recorded</span>}{row?.freshness === "stale" && <span className="band-High"> (over 180 days ago)</span>}</td></tr>
          </tbody></table>
        </div>
        <div className="panel small">
          <table className="key"><tbody>
            <tr><th>How to test</th><td>{rule.test || <span className="muted">Not given in the sheet</span>}</td></tr>
            <tr><th>Evidence</th><td>{rule.evidence || <span className="muted">Not given in the sheet</span>}</td></tr>
            <tr><th>DPDPA overlap</th><td>{rule.relationship === "stricter" ? "Stricter than" : rule.relationship === "same" ? "Same as" : "In tension with"} <a href="/obligations">{rule.dpdpa_obligation}</a> {ob?.name}</td></tr>
            {rule.dpdpa_ground && <tr><th>DPDPA ground</th><td>{rule.dpdpa_ground}</td></tr>}
            {rule.retention && <tr><th>Retention</th><td>{{ min: "Keep at least", max: "Delete within", policy: "Policy required, no fixed period", none: "Must not be stored" }[rule.retention.kind]}{rule.retention.period && ` ${rule.retention.period.amount} ${rule.retention.period.unit}`}{rule.retention.rolling && " (rolling)"}{rule.retention.trigger && <div className="muted">From: {rule.retention.trigger}</div>}{(rule.retention.kind === "min" || rule.retention.kind === "max") && !rule.retention.period && <div className="muted">{rule.retention.text}</div>}</td></tr>}
            {rule.frequency && <tr><th>How often</th><td>{rule.frequency.every ? `At least every ${rule.frequency.every.amount} ${rule.frequency.every.unit}` : "On events only"}{rule.frequency.events.length > 0 && <div className="muted">Also: {rule.frequency.events.join("; ")}</div>}{rule.frequency.covers && <div className="muted">Covers: {rule.frequency.covers}</div>}</td></tr>}
            {rule.storage_scope !== "none" && <tr><th>Storage scope</th><td>{{ primary: "Primary storage only", backups: "Includes backups", mirrors: "Includes mirror copies" }[rule.storage_scope]}</td></tr>}
          </tbody></table>
          {rule.ambiguity && <div className="note">Unsettled: {rule.ambiguity} <a href={`/questions?link=${rule.id}`}>Raise as an open question</a></div>}
        </div>
      </div>

      {row && <>
        <h2>Results {rule.tested_at === "entity" ? "for the company" : rule.tested_at === "activity" ? "per processing activity" : "per system"}</h2>
        {rule.tested_at === "system" && role !== "technical_reviewer" && <div className="notice warn small">Rules tested per system are recorded by the technical reviewer.</div>}
        {subjects.length === 0 && <div className="empty">No {rule.tested_at === "activity" ? "activities" : "systems"} in the register yet.</div>}
        <div className="tablewrap"><table>
          <thead><tr><th style={{ width: 220 }}>Where</th><th style={{ width: 220 }}>Current</th><th>Register hints</th><th style={{ width: 430 }}>Record</th></tr></thead>
          <tbody>{subjects.map((s) => {
            const r = e.obligationResults.find((x) => x.obligationId === id && x.activityId === s);
            const ev = e.evidence.filter((x) => r?.evidenceIds.includes(x.id));
            const hints = (a?.hints ?? []).filter((h) => h.key === `${id}|${s}`);
            const gap = (a?.gaps ?? []).find((g) => g.key === `${id}|${s}`);
            return (
              <tr key={s} id={s} className={r?.status === "not_applicable" ? "dim" : ""}>
                <td><strong>{s === "ENTITY" ? "Company-wide" : s}</strong><div className="muted small">{name(s)}</div></td>
                <td className="small">
                  {r ? <><strong>{STATUS[r.status]}</strong>{r.naReason && <div className="muted">{r.naReason}</div>}</> : <span className="muted">Not tested</span>}
                  {ev.map((x) => <EvidenceLine key={x.id} ev={x} back={`/sector/${id}#${s}`} />)}
                  {gap && <div><a href={`/gaps#${gap.key}`} className={gap.advisory ? "muted" : `band-${gap.band}`}>{gap.advisory ? "Advisory gap" : `${gap.band} gap`}</a></div>}
                </td>
                <td className="small">{hints.length ? hints.map((h) => <div key={h.text}>{h.text}</div>) : <span className="muted">—</span>}</td>
                <td>
                  <form action={recordSectorResult}>
                    <input type="hidden" name="ruleId" value={id} />
                    <input type="hidden" name="subject" value={s} />
                    <div className="inline" style={{ marginBottom: 6 }}>
                      <select name="status" defaultValue={r?.status ?? "not_met"}>
                        <option value="met">met</option><option value="partial">partially met</option>
                        <option value="not_met">not met</option><option value="unknown">unknown</option>
                        {rule.tested_at !== "entity" && <option value="not_applicable">not applicable here</option>}
                      </select>
                      <select name="evTier" defaultValue="1">
                        <option value="1">Tier 1 system record</option><option value="2">Tier 2 executed document</option>
                        <option value="3">Tier 3 walkthrough</option><option value="4">Tier 4 client statement</option>
                      </select>
                    </div>
                    <div className="inline">
                      <input name="evLocation" placeholder="Where the evidence is" size={20} />
                      <FileField />
                      {rule.tested_at !== "entity" && <input name="naReason" placeholder="Reason, if not applicable" size={18} defaultValue={r?.naReason} />}
                      <button type="submit">Save</button>
                    </div>
                  </form>
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </>}
    </>
  );
}
