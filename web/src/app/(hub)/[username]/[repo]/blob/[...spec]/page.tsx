import Link from "next/link";
import { redirect } from "next/navigation";
import { CodeView } from "@/components/repos/CodeView";
import { DeleteFileButton } from "@/components/repos/FileEditor";
import RepoMarkdown from "@/components/repos/Markdown";
import { RefSwitcher } from "@/components/repos/RepoControls";
import { Panel, PathCrumbs } from "@/components/repos/ui";
import { formatBytes, getBlob, getRepo, repoUrl, specOf, timeAgo } from "@/lib/repos";

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const MEDIA = /\.(mp4|webm|mp3|wav|ogg)$/i;
const MARKDOWN = /\.(md|markdown|mdown)$/i;

export default async function BlobPage({ params, searchParams }: PageProps<"/[username]/[repo]/blob/[...spec]">) {
  const { username: owner, repo: name, spec } = await params;
  const sp = await searchParams;
  const repo = await getRepo(owner, name);
  if (repo.empty) redirect(`/${repo.fullName}`);
  const blob = await getBlob(owner, name, specOf(spec));
  if (blob.type === "dir") redirect(repoUrl(repo.fullName, "tree", blob.ref, blob.path));

  const full = repo.fullName;
  const filename = blob.name ?? blob.path;
  const raw = repoUrl(full, "raw", blob.ref, blob.path);
  const canEdit = !!repo.viewer?.canWrite && blob.refKind === "branch";
  const showSource = sp.plain === "1";
  const text = blob.text ?? "";
  const lines = blob.text != null ? text.split("\n").length - (text.endsWith("\n") ? 1 : 0) : 0;

  let body: React.ReactNode;
  if (IMAGE.test(filename)) {
    body = (
      <div className="grid place-items-center bg-[repeating-conic-gradient(#ffffff08_0_25%,transparent_0_50%)] bg-[length:20px_20px] p-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- repo file */}
        <img src={raw} alt={filename} className="max-h-[70vh] max-w-full" />
      </div>
    );
  } else if (MEDIA.test(filename)) {
    body = (
      <div className="p-6">
        {/\.(mp3|wav|ogg)$/i.test(filename) ? <audio controls src={raw} className="w-full" /> : <video controls src={raw} className="max-h-[70vh] w-full" />}
      </div>
    );
  } else if (blob.binary) {
    body = (
      <div className="px-6 py-12 text-center text-sm text-muted">
        Binary file ({formatBytes(blob.size)}).{" "}
        <a href={`${raw}?download=1`} className="text-brand-hover hover:underline">
          Download
        </a>
      </div>
    );
  } else if (MARKDOWN.test(filename) && !showSource) {
    body = (
      <div className="px-6 py-6 md:px-8">
        <RepoMarkdown text={text} fullName={full} refName={blob.ref} filePath={blob.path} />
      </div>
    );
  } else {
    body = <CodeView text={text} filename={filename} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <RefSwitcher fullName={full} current={blob.ref} branches={repo.branches} tags={repo.tags} view="blob" path={blob.path} />
        <PathCrumbs fullName={full} refName={blob.ref} path={blob.path} last="text" />
      </div>

      {blob.lastCommit && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm">
          <span className="font-medium text-fg">{blob.lastCommit.authorName}</span>
          <Link href={`/${full}/commit/${blob.lastCommit.sha}`} className="min-w-0 flex-1 truncate text-muted hover:text-fg hover:underline">
            {blob.lastCommit.subject}
          </Link>
          <span className="font-mono text-xs text-muted">{blob.lastCommit.shortSha}</span>
          <span className="text-xs text-muted">{timeAgo(blob.lastCommit.committedAt)}</span>
          <Link href={repoUrl(full, "commits", blob.ref, blob.path)} className="text-xs text-soft hover:text-fg">
            History
          </Link>
        </div>
      )}

      {blob.truncated && (
        <p className="rounded-lg border border-gold-400/30 bg-gold-400/10 px-4 py-2 text-sm text-gold-200">
          This file is large; only the first 1 MB is shown.{" "}
          <a href={raw} className="underline">
            View raw
          </a>
        </p>
      )}

      <Panel
        header={
          <>
            <span className="flex-1 font-mono text-xs text-muted">
              {blob.text != null && `${lines} ${lines === 1 ? "line" : "lines"} · `}
              {formatBytes(blob.size)}
            </span>
            {MARKDOWN.test(filename) && !blob.binary && (
              <span className="flex overflow-hidden rounded-md border border-line text-xs">
                <Link href="?" className={`px-2.5 py-1 ${!showSource ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}>
                  Preview
                </Link>
                <Link href="?plain=1" className={`px-2.5 py-1 ${showSource ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}>
                  Code
                </Link>
              </span>
            )}
            <a href={raw} className="rounded-md px-2 py-1 text-xs text-soft hover:bg-fg/5 hover:text-fg">
              Raw
            </a>
            <a href={`${raw}?download=1`} className="rounded-md px-2 py-1 text-xs text-soft hover:bg-fg/5 hover:text-fg">
              Download
            </a>
            {canEdit && !blob.binary && !blob.truncated && (
              <Link href={repoUrl(full, "edit", blob.ref, blob.path)} className="rounded-md px-2 py-1 text-xs text-soft hover:bg-fg/5 hover:text-fg">
                Edit
              </Link>
            )}
            {canEdit && <DeleteFileButton owner={repo.owner.username} name={repo.name} branch={blob.ref} path={blob.path} head={blob.sha} />}
          </>
        }
      >
        {body}
      </Panel>
    </div>
  );
}
