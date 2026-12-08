import type { Metadata } from "next";
import Link from "next/link";
import { RepoCard } from "@/components/repos/ui";
import { explore, KIND_LABEL, type RepoKind } from "@/lib/repos";

export const metadata: Metadata = { title: "Explore repositories" };

const SORTS = { updated: "Recently updated", stars: "Most stars", new: "Newest", name: "Name" } as const;
type Sort = keyof typeof SORTS;

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 200) : "";
  const kind = typeof sp.kind === "string" && sp.kind in KIND_LABEL ? (sp.kind as RepoKind) : undefined;
  const sort: Sort = typeof sp.sort === "string" && sp.sort in SORTS ? (sp.sort as Sort) : "updated";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await explore({ q, kind, sort, page });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q, kind, sort: sort === "updated" ? undefined : sort, page: undefined, ...over } as Record<string, string | number | undefined>;
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return s ? `/explore?${s}` : "/explore";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brand">Community</p>
          <h1 className="display mt-1 text-3xl text-fg">Explore repositories</h1>
          <p className="mt-1.5 text-sm text-muted">Models, datasets and code that people host here. Clone anything public.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/new/import" className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-sm font-medium text-fg transition hover:bg-fg/10">
            Import repository
          </Link>
          <Link href="/new" className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-fg transition hover:bg-brand-hover">
            New repository
          </Link>
        </div>
      </header>

      <form action="/explore" className="flex flex-wrap items-center gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by name, description or owner"
          aria-label="Search repositories"
          className="min-w-64 flex-1 rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60"
        />
        {kind && <input type="hidden" name="kind" value={kind} />}
        <select
          name="sort"
          defaultValue={sort}
          aria-label="Sort"
          className="rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none focus:border-brand/60"
        >
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg hover:bg-fg/10">
          Search
        </button>
      </form>

      <nav className="flex flex-wrap gap-2" aria-label="Kind">
        {[undefined, ...(Object.keys(KIND_LABEL) as RepoKind[])].map((k) => (
          <Link
            key={k ?? "all"}
            href={link({ kind: k })}
            aria-current={kind === k ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm transition ${kind === k ? "border-brand/60 bg-brand/10 text-fg" : "border-line text-muted hover:text-fg"}`}
          >
            {k ? { model: "Models", dataset: "Datasets", code: "Code" }[k] : "All"}
          </Link>
        ))}
        <span className="ms-auto self-center text-sm text-muted">
          {data.total} {data.total === 1 ? "repository" : "repositories"}
        </span>
      </nav>

      {data.items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((r) => (
            <RepoCard key={r.id} repo={r} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="display text-lg text-fg">{q || kind ? "Nothing matches" : "No public repositories yet"}</p>
          <p className="mt-1 text-sm text-muted">
            {q || kind ? "Try another search." : "Be the first: "}
            {!(q || kind) && (
              <>
                <Link href="/new" className="text-brand-hover hover:underline">
                  create one
                </Link>{" "}
                or{" "}
                <Link href="/new/import" className="text-brand-hover hover:underline">
                  import one from GitHub, GitLab or Hugging Face
                </Link>
              </>
            )}
          </p>
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pages">
          {page > 1 && (
            <Link href={link({ page: page - 1 })} className="rounded-lg border border-line-strong px-3 py-1.5 text-soft hover:text-fg">
              ← Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={link({ page: page + 1 })} className="rounded-lg border border-line-strong px-3 py-1.5 text-soft hover:text-fg">
              Next →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
