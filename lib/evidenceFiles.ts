import "server-only";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { EvidenceFile } from "../src/types";
import { DATA } from "./store";
import { ALLOWED, MAX_BYTES } from "../src/evidenceTypes";
export { ALLOWED, MAX_BYTES };

// Uploaded evidence lives beside the engagement data, one folder per engagement. Nothing here is ever erased:
// removing a file moves it to data/evidence/<engagement>/_deleted.
export const INLINE = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".txt"]);

const ENG_RE = /^ENG-[A-Z0-9-]{1,20}$/;
const dir = (engId: string) => join(DATA, "evidence", engId);
const sha = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");

// Returns the saved file's record, or a reason it was refused.
export async function saveUpload(engId: string, evId: string, f: File): Promise<EvidenceFile | string> {
  if (!ENG_RE.test(engId)) return "Unknown engagement";
  const ext = extname(f.name).toLowerCase();
  if (!ALLOWED[ext]) return `${f.name}: only images, PDF, Word, Excel, text and email files can be attached`;
  if (f.size > MAX_BYTES) return `${f.name} is over 25 MB. Attach a smaller copy, or record where the file is instead`;
  const buf = Buffer.from(await f.arrayBuffer());
  const safe = f.name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || `file${ext}`;
  const stored = `${evId}-${safe}`;
  mkdirSync(dir(engId), { recursive: true });
  writeFileSync(join(dir(engId), stored), buf);
  return { name: f.name, stored, size: buf.length, type: ALLOWED[ext], sha256: sha(buf), uploadedOn: new Date().toISOString().slice(0, 10) };
}

export function filePath(engId: string, stored: string): string | undefined {
  if (!ENG_RE.test(engId) || !/^[A-Za-z0-9._-]+$/.test(stored)) return undefined;
  const p = join(dir(engId), stored);
  return existsSync(p) ? p : undefined;
}

// "ok" if the file is there and unchanged since upload.
export function checkFile(engId: string, f: EvidenceFile): "ok" | "missing" | "changed" {
  const p = filePath(engId, f.stored);
  if (!p) return "missing";
  return sha(readFileSync(p)) === f.sha256 ? "ok" : "changed";
}

export function setAside(engId: string, f: EvidenceFile) {
  const p = filePath(engId, f.stored);
  if (!p) return;
  mkdirSync(join(dir(engId), "_deleted"), { recursive: true });
  renameSync(p, join(dir(engId), "_deleted", `${new Date().toISOString().replace(/[:.]/g, "-")}-${f.stored}`));
}
