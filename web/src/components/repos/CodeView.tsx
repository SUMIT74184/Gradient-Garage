/** File contents and commit diffs (server components; highlighting happens here). */
import { highlight, highlightLines } from "@/lib/highlight";
import type { DiffFile } from "@/lib/repos-shared";

export async function CodeView({ text, filename }: { text: string; filename: string }) {
  const html = await highlight(text.replace(/\n$/, ""), filename);
  if (html) return <div className="code-view" dangerouslySetInnerHTML={{ __html: html }} />;
  const lines = text.replace(/\n$/, "").split("\n");
  return (
    <div className="code-view overflow-x-auto py-3 font-mono text-[13px] leading-[1.6]">
      <table className="min-w-max border-collapse">
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="hover:bg-fg/[0.03]">
              <td className="w-14 select-none pr-3 text-right align-top text-muted/60">{i + 1}</td>
              <td className="whitespace-pre pl-1 pr-4 text-soft">{l || " "}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Row = { kind: "hunk" | "add" | "del" | "ctx" | "note"; text: string; old?: number; new?: number };

function parsePatch(patch: string): Row[] {
  const rows: Row[] = [];
  let o = 0;
  let n = 0;
  for (const line of patch.split("\n")) {
    if (line.startsWith("@@")) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
      if (m) {
        o = Number(m[1]);
        n = Number(m[2]);
      }
      rows.push({ kind: "hunk", text: line });
    } else if (line.startsWith("+")) rows.push({ kind: "add", text: line.slice(1), new: n++ });
    else if (line.startsWith("-")) rows.push({ kind: "del", text: line.slice(1), old: o++ });
    else if (line.startsWith(" ")) rows.push({ kind: "ctx", text: line.slice(1), old: o++, new: n++ });
    else if (line.startsWith("\\")) rows.push({ kind: "note", text: line });
  }
  return rows;
}

const ROW_BG: Record<Row["kind"], string> = {
  hunk: "bg-sky-400/[0.07] text-sky-300/80",
  add: "bg-emerald-400/[0.09]",
  del: "bg-red-400/[0.09]",
  ctx: "",
  note: "text-muted italic",
};

const STATUS_STYLE: Record<DiffFile["status"], string> = {
  added: "text-emerald-300 border-emerald-400/30",
  deleted: "text-red-300 border-red-400/30",
  modified: "text-gold-300 border-gold-400/30",
  renamed: "text-sky-300 border-sky-400/30",
};

export async function DiffFileView({ file, viewHref }: { file: DiffFile; viewHref?: string }) {
  const rows = file.patch ? parsePatch(file.patch) : [];
  // Highlight added/context lines as the new file and removed lines as the old one
  const newSide = rows.filter((r) => r.kind === "add" || r.kind === "ctx");
  const oldSide = rows.filter((r) => r.kind === "del");
  const [hlNew, hlOld] = await Promise.all([
    highlightLines(newSide.map((r) => r.text), file.path),
    highlightLines(oldSide.map((r) => r.text), file.oldPath ?? file.path),
  ]);
  const html = new Map<Row, string>();
  if (hlNew) newSide.forEach((r, i) => html.set(r, hlNew[i]));
  if (hlOld) oldSide.forEach((r, i) => html.set(r, hlOld[i]));

  return (
    <section id={`diff-${encodeURIComponent(file.path)}`} className="overflow-hidden rounded-xl border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface-2/50 px-4 py-2 text-sm">
        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS_STYLE[file.status]}`}>{file.status}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">
          {file.oldPath && <span className="text-muted">{file.oldPath} → </span>}
          {file.path}
        </span>
        <span className="font-mono text-xs">
          <span className="text-emerald-300">+{file.additions}</span> <span className="text-red-300">−{file.deletions}</span>
        </span>
        {viewHref && file.status !== "deleted" && (
          <a href={viewHref} className="text-xs text-muted hover:text-fg">
            View file
          </a>
        )}
      </header>
      {file.binary ? (
        <p className="px-4 py-6 text-center text-sm text-muted">Binary file not shown.</p>
      ) : file.tooLarge || !file.patch ? (
        <p className="px-4 py-6 text-center text-sm text-muted">{file.tooLarge ? "This diff is too large to show." : "No content changes."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse font-mono text-[12.5px] leading-[1.55]">
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={ROW_BG[r.kind]}>
                  {r.kind === "hunk" || r.kind === "note" ? (
                    <td colSpan={4} className="px-4 py-1 whitespace-pre">
                      {r.text}
                    </td>
                  ) : (
                    <>
                      <td className="w-12 select-none pr-2 text-right align-top text-muted/60">{r.old ?? ""}</td>
                      <td className="w-12 select-none pr-2 text-right align-top text-muted/60">{r.new ?? ""}</td>
                      <td className={`w-5 select-none text-center align-top ${r.kind === "add" ? "text-emerald-300" : r.kind === "del" ? "text-red-300" : "text-muted/40"}`}>
                        {r.kind === "add" ? "+" : r.kind === "del" ? "−" : ""}
                      </td>
                      {html.has(r) ? (
                        <td className="whitespace-pre pr-6" dangerouslySetInnerHTML={{ __html: html.get(r) || " " }} />
                      ) : (
                        <td className="whitespace-pre pr-6 text-soft">{r.text || " "}</td>
                      )}
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
