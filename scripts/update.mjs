// Safe update: npm run update -- <path to new dpdpa-engine zip>
// Copies the new version's code over this folder. Never deletes anything, never touches data/
// (the zips don't contain it), and first keeps a dated copy of data/ next to this folder.
import { cpSync, existsSync, mkdtempSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const zip = process.argv[2] && resolve(process.argv[2].replace(/^~(?=\/)/, process.env.HOME ?? "~"));
if (!zip || !existsSync(zip)) { console.error("Usage: npm run update -- ~/Downloads/dpdpa-engine-vX-full.zip"); process.exit(1); }
const app = process.cwd();
if (!existsSync(join(app, "package.json"))) { console.error("Run this from inside the dpdpa-engine folder."); process.exit(1); }

if (existsSync(join(app, "data"))) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const backup = join(dirname(app), "dpdpa-backups", `data-${stamp}`);
  cpSync(join(app, "data"), backup, { recursive: true });
  console.log(`Backed up your data to ${backup}`);
}

const tmp = mkdtempSync(join(tmpdir(), "dpdpa-update-"));
execFileSync("unzip", ["-q", zip, "-d", tmp], { stdio: "inherit" });
const top = readdirSync(tmp).find((n) => existsSync(join(tmp, n, "package.json")));
const src = top ? join(tmp, top) : tmp;
if (!existsSync(join(src, "package.json"))) { console.error(`${basename(zip)} doesn't look like a dpdpa-engine zip.`); process.exit(1); }
cpSync(src, app, { recursive: true, force: true, filter: (p) => !/[\\/](data|node_modules|\.next)([\\/]|$)/.test(p.slice(src.length)) });
console.log(`Updated the code from ${basename(zip)}. Your data folder was not touched.`);
execFileSync("npm", ["install"], { stdio: "inherit", cwd: app, shell: process.platform === "win32" });
console.log("Done. Start the app with: npm run dev");
