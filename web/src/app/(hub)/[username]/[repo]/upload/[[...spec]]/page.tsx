import { notFound, redirect } from "next/navigation";
import { Uploader } from "@/components/repos/Uploader";
import { PathCrumbs } from "@/components/repos/ui";
import { getRepo, getTree, repoUrl, specOf } from "@/lib/repos";

export default async function UploadPage({ params }: PageProps<"/[username]/[repo]/upload/[[...spec]]">) {
  const { username: owner, repo: name, spec } = await params;
  const repo = await getRepo(owner, name);
  if (!repo.viewer?.canWrite) notFound();
  let branch = repo.defaultBranch;
  let dir = "";
  if (!repo.empty) {
    const tree = await getTree(owner, name, specOf(spec) || repo.defaultBranch);
    if (!tree) notFound();
    if (tree.refKind !== "branch" || tree.type === "file") redirect(repoUrl(repo.fullName, "tree", tree.ref, tree.path));
    branch = tree.ref;
    dir = tree.path;
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Upload to <PathCrumbs fullName={repo.fullName} refName={branch} path={dir} /> on <span className="font-mono text-soft">{branch}</span>
      </div>
      <Uploader
        owner={repo.owner.username}
        name={repo.name}
        branch={branch}
        dir={dir}
        maxFileMb={repo.limits.maxFileMb}
        cancelHref={dir ? repoUrl(repo.fullName, "tree", branch, dir) : `/${repo.fullName}`}
      />
    </div>
  );
}
