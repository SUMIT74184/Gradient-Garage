import { notFound } from "next/navigation";
import { RepoSettings } from "@/components/repos/RepoSettings";
import { getRepo } from "@/lib/repos";

export default async function SettingsPage({ params, searchParams }: PageProps<"/[username]/[repo]/settings">) {
  const { username: owner, repo: name } = await params;
  const repo = await getRepo(owner, name);
  if (!repo.viewer?.canWrite && !repo.viewer?.canDelete) notFound();
  return <RepoSettings repo={repo} saved={(await searchParams).saved === "1"} />;
}
