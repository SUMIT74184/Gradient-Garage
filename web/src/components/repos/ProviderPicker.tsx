"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { listProviderRepos } from "@/app/(hub)/actions";
import { buttonClass, inputClass } from "@/components/admin/ui";
import { ProviderIcon, connectHref } from "@/components/repos/ConnectedAccounts";
import { LockIcon } from "@/components/repos/ui";
import type { ProviderAccount, ProviderRepo } from "@/lib/repos-shared";
import { formatBytes } from "@/lib/repos-shared";

/** "Import from your GitHub / GitLab": the connected account's repositories, searchable; picking one fills the form. */
export function ProviderPicker({
  providers,
  onPick,
  isOwner = false,
}: {
  providers: ProviderAccount[];
  onPick: (repo: ProviderRepo, p: ProviderAccount) => void;
  isOwner?: boolean;
}) {
  const [active, setActive] = useState(() => (providers.find((p) => p.connection) ?? providers.find((p) => p.configured) ?? providers[0])?.host);
  const current = providers.find((p) => p.host === active);
  if (!current) return null;

  return (
    <section aria-label="Import from a connected account" className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold text-fg">Import from your account</h2>
        {providers.length > 1 &&
          providers.map((p) => (
            <button
              key={p.host}
              type="button"
              onClick={() => setActive(p.host)}
              aria-pressed={p.host === active}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition ${p.host === active ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}
            >
              <ProviderIcon provider={p.provider} className="size-3.5" />
              {p.label}
            </button>
          ))}
      </div>
      {current.connection ? (
        <RepoBrowser key={current.host} provider={current} onPick={onPick} />
      ) : !current.configured ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-muted">
            Connecting {current.label} isn&apos;t set up on this site yet.{" "}
            {isOwner ? (
              <Link href="/account#connections" className="text-brand-hover hover:underline">
                Set it up →
              </Link>
            ) : (
              "You can still paste a public repository's address below."
            )}
          </p>
          <button type="button" disabled className={`${buttonClass.secondary} cursor-not-allowed opacity-50`}>
            <ProviderIcon provider={current.provider} />
            Connect {current.provider === "github" ? "GitHub" : "GitLab"}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-muted">
            Connect {current.label} and your repositories show up here, private ones included. Read-only access
            {current.provider === "github" ? "; you choose which repositories on GitHub." : "."}
          </p>
          <a href={connectHref(current, "/new/import")} className={buttonClass.secondary}>
            <ProviderIcon provider={current.provider} />
            Connect {current.provider === "github" ? "GitHub" : "GitLab"}
          </a>
        </div>
      )}
    </section>
  );
}

function RepoBrowser({ provider, onPick }: { provider: ProviderAccount; onPick: (repo: ProviderRepo, p: ProviderAccount) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ProviderRepo[] | null>(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<{ text: string; reconnect: boolean } | null>(null);
  const [loading, start] = useTransition();

  function load(query: string, p: number) {
    start(async () => {
      const res = await listProviderRepos(provider.provider, provider.host, query, p);
      if (!res.ok) {
        setError({ text: res.error, reconnect: res.status === 409 });
        return;
      }
      setError(null);
      setItems((prev) => (p === 1 ? res.data.items : [...(prev ?? []), ...res.data.items]));
      setPage(p);
      setMore(res.data.hasMore);
    });
  }

  // First page on mount; then debounce the search box
  useEffect(() => {
    const t = setTimeout(() => load(q.trim(), 1), q ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>
          Signed in to {provider.label} as <span className="font-mono text-soft">{provider.connection?.login}</span>
        </span>
        {provider.provider === "github" && (
          <a href={connectHref(provider, "/new/import")} className="text-brand-hover hover:underline">
            Missing a repository? Choose which ones we can read
          </a>
        )}
      </div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search your repositories"
        aria-label={`Search your ${provider.label} repositories`}
        maxLength={100}
        className={inputClass}
      />
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-300">
          <span className="flex-1">{error.text}</span>
          {error.reconnect && (
            <a href={connectHref(provider, "/new/import")} className={buttonClass.secondary}>
              Connect again
            </a>
          )}
        </div>
      ) : items === null ? (
        <div className="h-32 animate-pulse rounded-lg bg-fg/5" aria-label="Loading repositories" />
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">
          {q ? "No repositories match." : provider.provider === "github" ? "No repositories yet. Choose which ones we can read on GitHub." : "No repositories found."}
        </p>
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line" aria-busy={loading}>
          {items.map((r) => (
            <li key={r.fullName} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-mono text-sm text-fg">
                  {r.fullName}
                  {r.private && <LockIcon className="size-3.5 shrink-0 text-muted" />}
                </p>
                <p className="truncate text-xs text-muted">
                  {[r.description, r.sizeBytes ? formatBytes(r.sizeBytes) : null, r.updatedAt ? `updated ${new Date(r.updatedAt).toLocaleDateString()}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button type="button" onClick={() => onPick(r, provider)} className={buttonClass.secondary}>
                Select
              </button>
            </li>
          ))}
        </ul>
      )}
      {more && !error && (
        <button type="button" disabled={loading} onClick={() => load(q.trim(), page + 1)} className={buttonClass.ghost}>
          {loading ? "Loading…" : "Show more"}
        </button>
      )}
    </div>
  );
}
