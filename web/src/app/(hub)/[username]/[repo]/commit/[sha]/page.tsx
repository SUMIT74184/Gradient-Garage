import Link from "next/link";
import { DiffFileView } from "@/components/repos/CodeView";
import { CopyButton } from "@/components/repos/RepoControls";
import { getCommit, getRepo, repoUrl, timeAgo } from "@/lib/repos";

export default async function CommitPage({ params }: PageProps<"/[username]/[repo]/commit/[sha]">) {
  const { username: owner, repo: name, sha } = await params;
  const [repo, c] = await Promise.all([getRepo(owner, name), getCommit(owner, name, sha)]);
  const full = repo.fullName;
  const { files, additions, deletions, truncated } = c.diff;
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-line bg-surface">
        <div className="space-y-2 p-5">
          <h2 className="display text-xl text-fg">{c.subject}</h2>
          {c.body && <pre className="whitespace-pre-wrap font-sans text-sm text-muted">{c.body}</pre>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface-2/50 px-5 py-3 text-sm">
          <span className="text-soft">
            <span className="font-medium text-fg">{c.authorName}</span> committed {timeAgo(c.committedAt)}
          </span>
          <span className="ms-auto flex flex-wrap items-center gap-3 text-xs text-muted">
            {c.parents.length > 0 && (
              <span>
                {c.parents.length > 1 ? "parents" : "parent"}{" "}
                {c.parents.map((p) => (
                  <Link key={p} href={`/${full}/commit/${p}`} className="ms-1 font-mono text-soft hover:text-fg hover:underline">
                    {p.slice(0, 7)}
                  </Link>
                ))}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              commit <span className="font-mono text-soft">{c.sha.slice(0, 12)}</span>
              <CopyButton text={c.sha} label="Copy full SHA" />
            </span>
            <Link href={repoUrl(full, "tree", c.sha)} className="rounded-md border border-line px-2 py-1 text-soft hover:text-fg">
              Browse files
            </Link>
          </span>
        </div>
      </section>

      <p className="text-sm text-muted">
        Showing <span className="text-fg">{files.length}</span> changed {files.length === 1 ? "file" : "files"} with{" "}
        <span className="text-emerald-300">{additions} additions</span> and <span className="text-red-300">{deletions} deletions</span>
        {c.parents.length > 1 && " (compared with the first parent)"}.
      </p>
      {truncated && (
        <p className="rounded-lg border border-gold-400/30 bg-gold-400/10 px-4 py-2 text-sm text-gold-200">This commit is large; some diffs aren&apos;t shown.</p>
      )}
      <div className="space-y-4">
        {files.map((f) => (
          <DiffFileView key={`${f.oldPath ?? ""}:${f.path}`} file={f} viewHref={repoUrl(full, "blob", c.sha, f.path)} />
        ))}
      </div>
    </div>
  );
}
