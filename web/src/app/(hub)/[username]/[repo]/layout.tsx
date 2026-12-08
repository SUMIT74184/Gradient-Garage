import Link from "next/link";
import { Suspense } from "react";
import { CloneMenu, StarButton } from "@/components/repos/RepoControls";
import { Avatar, KindBadge, VisibilityPill } from "@/components/repos/ui";
import { RepoTabs } from "@/components/repos/RepoTabs";
import { href as sectionHref } from "@/config/sections";
import { getRepo, siteOrigin } from "@/lib/repos";

/** Header shared by every page of a repo: name, kind, visibility, star, clone, tabs. */
export default async function RepoLayout({ children, params }: LayoutProps<"/[username]/[repo]">) {
  const { username: owner, repo: name } = await params;
  const [repo, origin] = await Promise.all([getRepo(owner, name), siteOrigin()]);
  const cloneUrl = `${origin}/${repo.fullName}.git`;
  return (
    <div className="space-y-6">
      <header className="space-y-4 border-b border-line pb-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Avatar owner={repo.owner} size={22} />
              <h1 className="display min-w-0 truncate text-xl md:text-2xl">
                <Link href={`/${repo.owner.username}`} className="text-soft hover:text-fg hover:underline">
                  {repo.owner.username}
                </Link>
                <span className="mx-1 text-muted">/</span>
                <Link href={`/${repo.fullName}`} className="font-semibold text-fg hover:underline">
                  {repo.name}
                </Link>
              </h1>
              <KindBadge kind={repo.kind} />
              <VisibilityPill visibility={repo.visibility} />
            </div>
            {repo.description && <p className="mt-2 max-w-3xl text-sm text-muted">{repo.description}</p>}
            {repo.source && (
              <p className="mt-2 text-xs text-muted">
                Imported from{" "}
                <a href={repo.source.url} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-soft hover:text-fg hover:underline">
                  {repo.source.url.replace(/^https?:\/\//, "")}
                </a>
              </p>
            )}
            {repo.catalog && (
              <p className="mt-2 text-xs text-muted">
                Featured in the catalog:{" "}
                <a href={`/${sectionHref(repo.catalog.type as "model")}`} className="text-brand-hover hover:underline">
                  {repo.catalog.name}
                </a>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StarButton owner={repo.owner.username} name={repo.name} starred={!!repo.viewer?.starred} count={repo.stars} />
            {!repo.empty && (
              <CloneMenu cloneUrl={cloneUrl} zipUrl={`/${repo.fullName}/archive/${encodeURIComponent(repo.defaultBranch)}`} isPrivate={repo.visibility === "private"} />
            )}
          </div>
        </div>
        {/* The tabs read the current path, which is request data: stream them in */}
        <Suspense fallback={<div className="h-[38px]" />}>
          <RepoTabs fullName={repo.fullName} canWrite={!!repo.viewer?.canWrite} canDelete={!!repo.viewer?.canDelete} />
        </Suspense>
      </header>
      {children}
    </div>
  );
}
