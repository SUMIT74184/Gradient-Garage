import { notFound, redirect } from "next/navigation";
import { FileEditor } from "@/components/repos/FileEditor";
import { getRepo, getTree, repoUrl, specOf } from "@/lib/repos";

export default async function NewFilePage({ params, searchParams }: PageProps<"/[username]/[repo]/new/[[...spec]]">) {
  const { username: owner, repo: name, spec } = await params;
  const sp = await searchParams;
  const repo = await getRepo(owner, name);
  if (!repo.viewer?.canWrite) notFound();
  let branch = repo.defaultBranch;
  let dir = "";
  let head: string | undefined;
  if (!repo.empty) {
    const tree = await getTree(owner, name, specOf(spec) || repo.defaultBranch);
    if (!tree) notFound();
    if (tree.refKind !== "branch") redirect(repoUrl(repo.fullName, "tree", tree.ref, tree.path));
    if (tree.type === "file") redirect(repoUrl(repo.fullName, "blob", tree.ref, tree.path));
    branch = tree.ref;
    dir = tree.path;
    head = tree.sha;
  }
  const fileName = typeof sp.name === "string" ? sp.name : "";
  return (
    <FileEditor
      owner={repo.owner.username}
      name={repo.name}
      branch={branch}
      mode="create"
      initialPath={dir ? `${dir}/${fileName}` : fileName}
      head={head}
      cancelHref={dir ? repoUrl(repo.fullName, "tree", branch, dir) : `/${repo.fullName}`}
    />
  );
}
