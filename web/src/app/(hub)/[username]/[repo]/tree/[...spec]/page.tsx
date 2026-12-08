import { redirect } from "next/navigation";
import { EmptyRepo, FileBrowser } from "@/components/repos/FileBrowser";
import { getRepo, getTree, repoUrl, siteOrigin, specOf } from "@/lib/repos";

export default async function TreePage({ params }: PageProps<"/[username]/[repo]/tree/[...spec]">) {
  const { username: owner, repo: name, spec } = await params;
  const repo = await getRepo(owner, name);
  const tree = repo.empty ? null : await getTree(owner, name, specOf(spec));
  if (!tree) return <EmptyRepo repo={repo} cloneUrl={`${await siteOrigin()}/${repo.fullName}.git`} />;
  if (tree.type === "file") redirect(repoUrl(repo.fullName, "blob", tree.ref, tree.path));
  return <FileBrowser repo={repo} tree={tree} />;
}
