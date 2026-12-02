import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";

// Renders CHANGELOG.md: headings, bullets, paragraphs, **bold** and `code`. Edit the file, not this page.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((part, i) =>
    part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part.startsWith("`") ? <code key={i}>{part.slice(1, -1)}</code>
      : part);
}

export default function Changes() {
  let md = "";
  try { md = readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8"); } catch { md = "# Version history\n\nCHANGELOG.md is missing from the app folder."; }
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={`ul${out.length}`}>{list}</ul>); list = []; } };
  md.split(/\r?\n/).forEach((line, i) => {
    if (line.startsWith("- ")) { list.push(<li key={i}>{inline(line.slice(2))}</li>); return; }
    flush();
    if (line.startsWith("### ")) out.push(<h3 key={i}>{inline(line.slice(4))}</h3>);
    else if (line.startsWith("## ")) out.push(<h2 key={i}>{inline(line.slice(3))}</h2>);
    else if (line.startsWith("# ")) out.push(<h1 key={i}>{inline(line.slice(2))}</h1>);
    else if (line.trim()) out.push(<p key={i} className="small" style={{ maxWidth: 860 }}>{inline(line)}</p>);
  });
  flush();
  return <div className="guide changelog">{out}<p className="muted small" style={{ marginTop: 20 }}>This page shows the file <code>CHANGELOG.md</code> in the app folder. Edit that file to add an entry; the page updates on refresh.</p></div>;
}
