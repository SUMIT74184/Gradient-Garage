"use client";

import { useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import type { RepoKind, RepoSummary } from "@/lib/profile-types";
import { KIND_LABEL, RepoRow } from "./RepoCard";

const SORTS = { updated: "Last updated", name: "Name", stars: "Stars" } as const;

const field = "rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm text-fg outline-none focus:border-brand/60";

/** Repositories tab: search, filter by kind and language, sort. */
export default function RepoList({
  repos,
  sample,
  showOwner,
  empty,
  actions,
}: {
  repos: RepoSummary[];
  sample?: boolean;
  showOwner?: boolean;
  empty: ReactNode;
  /** Buttons at the end of the filter row (e.g. New / Import on your own profile) */
  actions?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<RepoKind | "">("");
  const [lang, setLang] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("updated");
  const languages = useMemo(() => [...new Set(repos.map((r) => r.language).filter(Boolean) as string[])].sort(), [repos]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return repos
      .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.description.toLowerCase().includes(needle) || r.topics.some((t) => t.includes(needle)))
      .filter((r) => !kind || r.kind === kind)
      .filter((r) => !lang || r.language === lang)
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "stars" ? b.stars - a.stars : b.updatedAt.localeCompare(a.updatedAt)));
  }, [repos, q, kind, lang, sort]);

  const filtered = q || kind || lang;
  return (
    <div>
      <div className="flex flex-wrap gap-2 border-b border-line pb-4">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a repository…" aria-label="Find a repository" className={`${field} min-w-0 flex-1 basis-60`} />
        <select value={kind} onChange={(e) => setKind(e.target.value as RepoKind | "")} aria-label="Type" className={field}>
          <option value="">Type: All</option>
          {(Object.keys(KIND_LABEL) as RepoKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        {languages.length > 0 && (
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language" className={field}>
            <option value="">Language: All</option>
            {languages.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Sort" className={field}>
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              Sort: {v}
            </option>
          ))}
        </select>
        {actions}
      </div>
      {filtered && (
        <p className="flex items-center justify-between border-b border-line py-3 text-sm text-muted">
          <span>
            <strong className="text-fg">{shown.length}</strong> result{shown.length === 1 ? "" : "s"}
            {kind && ` · ${KIND_LABEL[kind]}`}
            {lang && ` · ${lang}`}
          </span>
          <button type="button" onClick={() => (setQ(""), setKind(""), setLang(""))} className="text-brand-hover hover:underline">
            Clear filter
          </button>
        </p>
      )}
      {shown.length ? (
        <ul>
          {shown.map((r) => (
            <RepoRow key={`${r.owner}/${r.name}`} repo={r} sample={sample} showOwner={showOwner} />
          ))}
        </ul>
      ) : (
        <EmptyState>{filtered ? "No repositories match." : empty}</EmptyState>
      )}
    </div>
  );
}
