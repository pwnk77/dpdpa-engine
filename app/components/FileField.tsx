"use client";
import { ACCEPT, MAX_BYTES } from "../../src/evidenceTypes";

// The evidence upload box, with the redaction reminder. Refuses files over 25 MB before they are sent.
export function FileField() {
  return (
    <label className="filefield small" title="Images, PDF, Word, Excel, text or email files, up to 25 MB">
      <input type="file" name="evFile" accept={ACCEPT} onChange={(ev) => {
        const input = ev.currentTarget;
        const f = input.files?.[0];
        input.setCustomValidity(f && f.size > MAX_BYTES ? `${f.name} is over 25 MB. Attach a smaller copy, or record where the file is instead.` : "");
        input.reportValidity();
      }} />
      <span className="muted">Redact personal data you don't need to prove the point.</span>
    </label>
  );
}
