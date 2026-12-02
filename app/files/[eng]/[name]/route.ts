import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { currentActor, visibleTo } from "../../../../lib/store";
import { ALLOWED, filePath, INLINE } from "../../../../lib/evidenceFiles";

// Serves an uploaded evidence file to someone who can see the engagement.
export async function GET(_req: Request, { params }: { params: Promise<{ eng: string; name: string }> }) {
  const { eng, name } = await params;
  const actor = await currentActor();
  if (!visibleTo(actor.person).some((s) => s.engagement.id === eng)) return new Response("Not found", { status: 404 });
  const p = filePath(eng, name);
  if (!p) return new Response("Not found", { status: 404 });
  const ext = extname(name).toLowerCase();
  const disposition = INLINE.has(ext) ? "inline" : "attachment";
  return new Response(readFileSync(p), {
    headers: {
      "Content-Type": ALLOWED[ext] ?? "application/octet-stream",
      "Content-Disposition": `${disposition}; filename="${name.replace(/^EV-\d+-/, "")}"`,
      "X-Content-Type-Options": "nosniff",
      // Chrome won't show a PDF under a sandbox policy, so PDFs get none; everything else is locked down.
      ...(ext === ".pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }),
    },
  });
}
