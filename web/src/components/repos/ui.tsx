/** Presentational pieces for repositories (no hooks: usable from server and client components). */
import Link from "next/link";
import type { ReactNode } from "react";
import { KIND_LABEL, encPath, formatBytes, timeAgo, type Repo, type RepoKind, type RepoOwner, type Visibility } from "@/lib/repos-shared";

const KIND_STYLE: Record<RepoKind, string> = {
  model: "border-brand/30 bg-brand/10 text-brand-hover",
  dataset: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  code: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
};

export function KindBadge({ kind }: { kind: RepoKind }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_STYLE[kind]}`}>
      <KindIcon kind={kind} className="size-3" />
      {KIND_LABEL[kind]}
    </span>
  );
}

export function VisibilityPill({ visibility }: { visibility: Visibility }) {
  return visibility === "private" ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/40 bg-gold-400/10 px-2 py-0.5 text-[11px] font-medium text-gold-300">
      <LockIcon className="size-3" />
      Private
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-medium text-muted">Public</span>
  );
}

export function Avatar({ owner, size = 24 }: { owner: Pick<RepoOwner, "username" | "name" | "avatarUrl">; size?: number }) {
  const initial = (owner.name || owner.username || "?")[0]?.toUpperCase();
  return owner.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- provider avatar
    <img src={owner.avatarUrl} alt="" width={size} height={size} className="shrink-0 rounded-full border border-line object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full border border-line bg-brand/20 font-semibold text-brand-hover"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {initial}
    </span>
  );
}

export function RepoCard({ repo, showOwner = true }: { repo: Repo; showOwner?: boolean }) {
  return (
    <article className="group relative flex flex-col rounded-xl border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-surface-2/60">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate font-mono text-sm">
          <Link href={`/${repo.fullName}`} className="after:absolute after:inset-0">
            {showOwner && <span className="text-muted">{repo.owner.username}/</span>}
            <span className="font-semibold text-fg group-hover:text-brand-hover">{repo.name}</span>
          </Link>
        </h3>
        <div className="flex shrink-0 items-center gap-1.5">
          {repo.visibility === "private" && <VisibilityPill visibility="private" />}
          <KindBadge kind={repo.kind} />
        </div>
      </div>
      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted">{repo.description || <span className="italic opacity-60">No description</span>}</p>
      <div className="mt-3 flex items-center gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <StarIcon className="size-3.5" />
          {repo.stars}
        </span>
        {repo.sizeBytes > 0 && <span>{formatBytes(repo.sizeBytes)}</span>}
        <span className="ms-auto">{repo.pushedAt ? `Updated ${timeAgo(repo.pushedAt)}` : `Created ${timeAgo(repo.createdAt)}`}</span>
      </div>
    </article>
  );
}

/** owner / repo / dir / dir / file, each part a link. */
export function PathCrumbs({ fullName, refName, path, last = "link" }: { fullName: string; refName: string; path: string; last?: "link" | "text" }) {
  const parts = path ? path.split("/") : [];
  const repo = fullName.split("/")[1];
  return (
    <nav aria-label="Path" className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-sm">
      <Link href={`/${fullName}/tree/${encPath(refName)}`} className="font-semibold text-brand-hover hover:underline">
        {repo}
      </Link>
      {parts.map((p, i) => {
        const href = `/${fullName}/tree/${encPath(refName)}/${encPath(parts.slice(0, i + 1).join("/"))}`;
        const isLast = i === parts.length - 1;
        return (
          <span key={i} className="inline-flex items-center gap-1">
            <span className="text-muted">/</span>
            {isLast && last === "text" ? <span className="text-fg">{p}</span> : <Link href={href} className="text-soft hover:text-fg hover:underline">{p}</Link>}
          </span>
        );
      })}
    </nav>
  );
}

export function Panel({ children, className = "", header }: { children: ReactNode; className?: string; header?: ReactNode }) {
  return (
    <section className={`overflow-hidden rounded-xl border border-line bg-surface ${className}`}>
      {header && <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface-2/50 px-4 py-2.5 text-sm">{header}</div>}
      {children}
    </section>
  );
}

// ---------- icons ----------

type IconProps = { className?: string };

export function KindIcon({ kind, className = "size-4" }: { kind: RepoKind } & IconProps) {
  if (kind === "model")
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="5" cy="6" r="2" /><circle cx="5" cy="18" r="2" /><circle cx="19" cy="12" r="2" /><circle cx="12" cy="12" r="2" />
        <path d="M7 6.8 10.2 11M7 17.2l3.2-4.2M14 12h3" />
      </svg>
    );
  if (kind === "dataset")
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
    </svg>
  );
}

export function FolderIcon({ className = "size-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.06.44L11.5 7h8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z" />
    </svg>
  );
}

export function FileIcon({ className = "size-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8l-5-5Z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}

export function StarIcon({ className = "size-4", filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon({ className = "size-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function BranchIcon({ className = "size-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="7" r="2" />
      <path d="M6 7v10M18 9c0 5-6 4-11.2 8.5" />
    </svg>
  );
}

export function HistoryIcon({ className = "size-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" />
    </svg>
  );
}
