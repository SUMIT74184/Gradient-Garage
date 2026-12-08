"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setStar } from "@/app/profile-actions";
import { useMember } from "@/components/MemberProvider";
import { LanguageDot } from "@/components/ui";
import { formatCompact, formatDate } from "@/lib/format";
import type { RepoKind, RepoSummary } from "@/lib/profile-types";
import { LockIcon, RepoIcon, StarIcon } from "./icons";

export const KIND_LABEL: Record<RepoKind, string> = { model: "Model", dataset: "Dataset", code: "Code" };

export function KindBadge({ kind, visibility }: { kind: RepoKind; visibility?: RepoSummary["visibility"] }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-px text-[11px] text-muted">
      {visibility === "private" && <LockIcon className="size-3" />}
      {visibility === "private" ? "Private" : "Public"} · {KIND_LABEL[kind]}
    </span>
  );
}

export function StarButton({ repo, sample }: { repo: RepoSummary; sample?: boolean }) {
  const { user } = useMember();
  const router = useRouter();
  const [starred, setStarred] = useState(!!repo.isStarred);
  const [count, setCount] = useState(repo.stars);
  const [, start] = useTransition();
  const toggle = () => {
    if (user === null) return router.push(`/login?next=${encodeURIComponent(`/${repo.owner}`)}`);
    const next = !starred;
    setStarred(next);
    setCount((c) => c + (next ? 1 : -1));
    if (sample) return;
    start(async () => {
      const res = await setStar(repo.owner, repo.name, next);
      if (!res.ok) {
        setStarred(!next);
        setCount((c) => c + (next ? -1 : 1));
      }
    });
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={starred}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
        starred ? "border-gold-400/40 bg-gold-400/10 text-gold-300" : "border-line bg-surface-2 text-soft hover:border-line-strong hover:text-fg"
      }`}
    >
      <StarIcon className="size-3.5" filled={starred} />
      {starred ? "Starred" : "Star"}
      <span className="rounded-full bg-fg/10 px-1.5 tabular-nums">{formatCompact(count)}</span>
    </button>
  );
}

function Meta({ repo }: { repo: RepoSummary }) {
  return (
    <>
      {repo.language && <LanguageDot language={repo.language} />}
      {repo.stars > 0 && (
        <span className="inline-flex items-center gap-1">
          <StarIcon className="size-3.5" />
          {formatCompact(repo.stars)}
        </span>
      )}
    </>
  );
}

/** Compact card for the pinned grid and Stars tab. */
export function RepoCard({ repo, showOwner }: { repo: RepoSummary; showOwner?: boolean }) {
  return (
    <li className="flex flex-col rounded-xl border border-line bg-surface p-4 transition hover:border-line-strong">
      <div className="flex items-center gap-2">
        <RepoIcon className="size-4 shrink-0 text-muted" />
        <Link href={`/${repo.owner}/${repo.name}`} className="truncate text-sm font-semibold text-brand-hover hover:underline">
          {showOwner && <span className="font-normal">{repo.owner} / </span>}
          {repo.name}
        </Link>
        <span className="ms-auto shrink-0">
          <KindBadge kind={repo.kind} visibility={repo.visibility} />
        </span>
      </div>
      <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-muted">{repo.description || "No description."}</p>
      <div className="mt-3 flex items-center gap-4 text-xs text-muted">
        <Meta repo={repo} />
      </div>
    </li>
  );
}

/** Full-width row for the Repositories tab. */
export function RepoRow({ repo, sample, showOwner }: { repo: RepoSummary; sample?: boolean; showOwner?: boolean }) {
  return (
    <li className="flex gap-4 border-b border-line py-4 first:pt-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/${repo.owner}/${repo.name}`} className="text-base font-semibold text-brand-hover hover:underline">
            {showOwner && <span className="font-normal">{repo.owner} / </span>}
            {repo.name}
          </Link>
          <KindBadge kind={repo.kind} visibility={repo.visibility} />
        </div>
        {repo.description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{repo.description}</p>}
        {repo.topics.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {repo.topics.map((t) => (
              <li key={t} className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs text-brand-hover">
                {t}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <Meta repo={repo} />
          {repo.license && <span>{repo.license}</span>}
          <span>Updated {formatDate(repo.updatedAt)}</span>
        </div>
      </div>
      <div className="shrink-0">
        <StarButton repo={repo} sample={sample} />
      </div>
    </li>
  );
}
