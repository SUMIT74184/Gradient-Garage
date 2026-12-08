import type { Metadata } from "next";
import { EmptyRepo, FileBrowser } from "@/components/repos/FileBrowser";
import { getRepo, getTree, siteOrigin } from "@/lib/repos";

export async function generateMetadata({ params }: PageProps<"/[username]/[repo]">): Promise<Metadata> {
  const { username: owner, repo } = await params;
  return { title: `${owner}/${repo.replace(/\.git$/, "")}` };
}

export default async function RepoHome({ params }: PageProps<"/[username]/[repo]">) {
  const { username: owner, repo: name } = await params;
  const repo = await getRepo(owner, name);
  const tree = repo.empty ? null : await getTree(owner, name, "");
  if (!tree) return <EmptyRepo repo={repo} cloneUrl={`${await siteOrigin()}/${repo.fullName}.git`} />;
  return <FileBrowser repo={repo} tree={tree} />;
}
