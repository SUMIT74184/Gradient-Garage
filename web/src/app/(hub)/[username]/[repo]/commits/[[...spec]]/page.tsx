import Link from "next/link";
import { redirect } from "next/navigation";
import { RefSwitcher } from "@/components/repos/RepoControls";
import { Panel, PathCrumbs } from "@/components/repos/ui";
import { getCommits, getRepo, repoUrl, specOf, timeAgo, type Commit } from "@/lib/repos";

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function CommitsPage({ params, searchParams }: PageProps<"/[username]/[repo]/commits/[[...spec]]">) {
  const { username: owner, repo: name, spec } = await params;
  const sp = await searchParams;
  const repo = await getRepo(owner, name);
  if (repo.empty) redirect(`/${repo.fullName}`);
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await getCommits(owner, name, specOf(spec), page);
  const full = repo.fullName;

  const groups = new Map<string, Commit[]>();
  for (const c of data.commits) {
    const k = day.format(new Date(c.committedAt));
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const here = repoUrl(full, "commits", data.ref, data.path);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <RefSwitcher fullName={full} current={data.ref} branches={repo.branches} tags={repo.tags} view="commits" path={data.path} />
        {data.path ? (
          <span className="flex items-center gap-2 text-sm text-muted">
            History for <PathCrumbs fullName={full} refName={data.ref} path={data.path} />
          </span>
        ) : (
          <span className="text-sm text-muted">Commit history</span>
        )}
      </div>

      {[...groups].map(([label, commits]) => (
        <section key={label} className="space-y-2">
          <h2 className="flex items-center gap-2 text-xs font-medium text-muted">
            <span className="size-2 rounded-full border border-line-strong" aria-hidden="true" />
            Commits on {label}
          </h2>
          <Panel>
            <ul className="divide-y divide-line">
              {commits.map((c) => (
                <li key={c.sha} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-fg/[0.03]">
                  <div className="min-w-0 flex-1">
                    <Link href={`/${full}/commit/${c.sha}`} className="block truncate text-sm font-medium text-fg hover:text-brand-hover hover:underline">
                      {c.subject}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      <span className="text-soft">{c.authorName}</span> committed {timeAgo(c.committedAt)}
                    </p>
                  </div>
                  <Link href={`/${full}/commit/${c.sha}`} className="rounded-md border border-line px-2 py-1 font-mono text-xs text-soft hover:border-line-strong hover:text-fg">
                    {c.shortSha}
                  </Link>
                  <Link href={repoUrl(full, "tree", c.sha)} className="rounded-md px-2 py-1 text-xs text-muted hover:bg-fg/5 hover:text-fg" title="Browse the files at this commit">
                    Browse files
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ))}
      {data.commits.length === 0 && <p className="text-sm text-muted">No commits here.</p>}

      {(page > 1 || data.hasMore) && (
        <nav className="flex justify-center gap-2" aria-label="Pages">
          {page > 1 && (
            <Link href={`${here}?page=${page - 1}`} className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-soft hover:text-fg">
              ← Newer
            </Link>
          )}
          {data.hasMore && (
            <Link href={`${here}?page=${page + 1}`} className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-soft hover:text-fg">
              Older →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
