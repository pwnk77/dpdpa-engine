import { removeEvidence } from "../../lib/actions";
import { checkFile } from "../../lib/evidenceFiles";
import { currentEngagementId } from "../../lib/store";
import type { Evidence } from "../../src/types";

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// One piece of evidence, with its attached file if any, and a remove button. Removal is logged and scores are re-checked.
export async function EvidenceLine({ ev, back }: { ev: Evidence; back: string }) {
  const eng = await currentEngagementId();
  const state = ev.file ? checkFile(eng, ev.file) : undefined;
  return (
    <div className="evline">
      <span className="muted">{ev.id} · tier {ev.tier} · {ev.file ? "" : ev.location}{ev.shows ? `${ev.file ? "" : " · "}${ev.shows}` : ""}</span>
      {ev.file && (
        <span>
          {state === "missing" ? <span className="band-High">{ev.file.name} (file missing)</span>
            : <a href={`/files/${eng}/${ev.file.stored}`} target="_blank" rel="noopener">{ev.file.name}</a>}
          <span className="muted"> ({kb(ev.file.size)})</span>
          {state === "changed" && <span className="band-Critical" title="The file's fingerprint no longer matches the one taken at upload"> changed since upload</span>}
          {ev.location !== "Attached file" && <span className="muted"> · {ev.location}</span>}
        </span>
      )}
      <form action={removeEvidence}>
        <input type="hidden" name="evId" value={ev.id} />
        <input type="hidden" name="back" value={back} />
        <button className="link" type="submit" title="Remove this evidence (logged; any attached file is kept aside, not erased)">remove</button>
      </form>
    </div>
  );
}
