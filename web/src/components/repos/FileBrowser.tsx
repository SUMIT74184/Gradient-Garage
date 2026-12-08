/** Folder view (file list + README) and the empty-repo setup screen. Server components. */
import Link from "next/link";
import RepoMarkdown from "@/components/repos/Markdown";
import { CopyButton, RefSwitcher } from "@/components/repos/RepoControls";
import { FileIcon, FolderIcon, HistoryIcon, Panel, PathCrumbs } from "@/components/repos/ui";
import { encPath, formatBytes, repoUrl, timeAgo, type RepoDetail, type Tree } from "@/lib/repos";

export function FileBrowser({ repo, tree }: { repo: RepoDetail; tree: Tree }) {
  const full = repo.fullName;
  const canEdit = !!repo.viewer?.canWrite && tree.refKind === "branch";
  const parent = tree.path.split("/").slice(0, -1).join("/");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <RefSwitcher fullName={full} current={tree.ref} branches={repo.branches} tags={repo.tags} view="tree" path={tree.path} />
        {tree.path && <PathCrumbs fullName={full} refName={tree.ref} path={tree.path} last="text" />}
        <div className="ms-auto flex items-center gap-2">
          {canEdit && (
            <>
              <Link href={repoUrl(full, "new", tree.ref, tree.path)} className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-fg transition hover:bg-fg/10">
                New file
              </Link>
              <Link href={repoUrl(full, "upload", tree.ref, tree.path)} className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-fg transition hover:bg-fg/10">
                Upload files
              </Link>
            </>
          )}
        </div>
      </div>

      <Panel
        header={
          <>
            {tree.lastCommit ? (
              <span className="flex min-w-0 flex-1 items-center gap-2 text-soft">
                <span className="shrink-0 font-medium text-fg">{tree.lastCommit.authorName}</span>
                <Link href={`/${full}/commit/${tree.lastCommit.sha}`} className="min-w-0 truncate text-muted hover:text-fg hover:underline">
                  {tree.lastCommit.subject}
                </Link>
              </span>
            ) : (
              <span className="flex-1" />
            )}
            {tree.lastCommit && (
              <Link href={`/${full}/commit/${tree.lastCommit.sha}`} className="font-mono text-xs text-muted hover:text-fg">
                {tree.lastCommit.shortSha}
              </Link>
            )}
            {tree.lastCommit && <span className="text-xs text-muted">{timeAgo(tree.lastCommit.committedAt)}</span>}
            <Link href={repoUrl(full, "commits", tree.ref, tree.path)} className="inline-flex items-center gap-1 text-xs text-soft hover:text-fg">
              <HistoryIcon className="size-3.5" />
              {tree.commitCount} {tree.commitCount === 1 ? "commit" : "commits"}
            </Link>
          </>
        }
      >
        <table className="w-full text-sm">
          <tbody className="divide-y divide-line">
            {tree.path && (
              <tr className="hover:bg-fg/[0.03]">
                <td colSpan={4} className="px-4 py-2">
                  <Link href={parent ? repoUrl(full, "tree", tree.ref, parent) : repoUrl(full, "tree", tree.ref)} className="block font-mono text-muted hover:text-fg">
                    ..
                  </Link>
                </td>
              </tr>
            )}
            {tree.entries?.map((e) => {
              const href = e.type === "dir" ? repoUrl(full, "tree", tree.ref, e.path) : e.type === "submodule" ? undefined : repoUrl(full, "blob", tree.ref, e.path);
              return (
                <tr key={e.path} className="group hover:bg-fg/[0.03]">
                  <td className="w-[38%] max-w-0 px-4 py-2">
                    <span className="flex items-center gap-2.5">
                      {e.type === "dir" ? <FolderIcon className="size-4 shrink-0 text-sky-300/80" /> : <FileIcon className="size-4 shrink-0 text-muted" />}
                      {href ? (
                        <Link href={href} className="truncate text-fg hover:text-brand-hover hover:underline">
                          {e.name}
                        </Link>
                      ) : (
                        <span className="truncate text-muted" title="Submodule">
                          {e.name} @
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="max-w-0 px-4 py-2 max-md:hidden">
                    {e.lastCommit && (
                      <Link href={`/${full}/commit/${e.lastCommit.sha}`} className="block truncate text-muted hover:text-fg hover:underline">
                        {e.lastCommit.subject}
                      </Link>
                    )}
                  </td>
                  <td className="w-24 px-4 py-2 text-right font-mono text-xs text-muted max-sm:hidden">{e.type === "file" ? formatBytes(e.size) : ""}</td>
                  <td className="w-32 whitespace-nowrap px-4 py-2 text-right text-xs text-muted">{e.lastCommit ? timeAgo(e.lastCommit.committedAt) : ""}</td>
                </tr>
              );
            })}
            {tree.entries?.length === 0 && (
              <tr>
                <td className="px-4 py-8 text-center text-sm text-muted">This folder is empty.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>

      {tree.readme ? (
        <Panel
          header={
            <>
              <span className="flex-1 font-mono text-xs text-soft">{tree.readme.name}</span>
              {canEdit && (
                <Link href={repoUrl(full, "edit", tree.ref, tree.readme.path)} className="text-xs text-muted hover:text-fg">
                  Edit
                </Link>
              )}
            </>
          }
        >
          <div className="px-6 py-6 md:px-8">
            {/\.(md|markdown|mdown)$/i.test(tree.readme.name) ? (
              <RepoMarkdown text={tree.readme.text} fullName={full} refName={tree.ref} filePath={tree.readme.path} />
            ) : (
              <pre className="whitespace-pre-wrap font-mono text-sm text-soft">{tree.readme.text}</pre>
            )}
            {tree.readme.truncated && <p className="mt-4 text-xs text-muted">README truncated; open the file to see all of it.</p>}
          </div>
        </Panel>
      ) : (
        !tree.path &&
        canEdit && (
          <div className="rounded-xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">
            Add a README so people know what this is.{" "}
            <Link href={`${repoUrl(full, "new", tree.ref)}?name=README.md`} className="text-brand-hover hover:underline">
              Add README
            </Link>
          </div>
        )
      )}
    </div>
  );
}

export function EmptyRepo({ repo, cloneUrl }: { repo: RepoDetail; cloneUrl: string }) {
  const canWrite = !!repo.viewer?.canWrite;
  const branch = repo.defaultBranch;
  const fresh = `echo "# ${repo.name}" >> README.md
git init
git add README.md
git commit -m "first commit"
git branch -M ${branch}
git remote add origin ${cloneUrl}
git push -u origin ${branch}`;
  const existing = `git remote add origin ${cloneUrl}
git branch -M ${branch}
git push -u origin ${branch}`;
  if (!canWrite) {
    return (
      <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
        <p className="display text-lg text-fg">This repository is empty</p>
        <p className="mt-1 text-sm text-muted">Nothing has been pushed yet.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Panel header={<span className="font-semibold text-fg">Quick setup</span>}>
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <Link href={repoUrl(repo.fullName, "upload", branch)} className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-fg hover:bg-brand-hover">
              Upload files
            </Link>
            <Link href={repoUrl(repo.fullName, "new", branch)} className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg hover:bg-fg/10">
              Create a file
            </Link>
            <span className="text-sm text-muted">or push with git:</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-line bg-ink/60 py-1 pl-3 pr-1">
            <code className="min-w-0 flex-1 truncate font-mono text-xs text-soft">{cloneUrl}</code>
            <CopyButton text={cloneUrl} />
          </div>
          <p className="text-xs text-muted">
            Git asks for a password the first time: use an{" "}
            <Link href="/account#tokens" className="text-brand-hover hover:underline">
              access token
            </Link>{" "}
            with write access (any username works).
          </p>
          <Snippet title="Create a new repository on the command line" code={fresh} />
          <Snippet title="…or push an existing repository" code={existing} />
        </div>
      </Panel>
    </div>
  );
}

function Snippet({ title, code }: { title: string; code: string }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-fg">{title}</p>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto rounded-lg border border-line bg-black/50 p-4 font-mono text-xs leading-relaxed text-soft">{code}</pre>
    </div>
  );
}

export const blobHref = (full: string, ref: string, path: string) => `/${full}/blob/${encPath(ref)}/${encPath(path)}`;
