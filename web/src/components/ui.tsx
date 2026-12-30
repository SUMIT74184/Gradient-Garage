"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMember } from "@/components/MemberProvider";
import { useSections } from "@/components/SiteContentProvider";
import { itemHref, openInPlace } from "@/lib/itemRoutes";
import { isPreview } from "@/lib/preview";
import type { Selection } from "@/lib/types";

export type ItemType = Selection["type"];

/** Singular name per item type ("Checkpoint", "Corpus"…), as set in the admin panel. */
export function useTypeLabel(): Record<ItemType, string> {
  const s = useSections();
  return { model: s.model.item, library: s.library.item, dataset: s.dataset.item, demo: s.demo.item };
}

/** One line glyph per kind of item, used in tiles, the palette and drawers. */
export function TypeIcon({ type, className = "size-5" }: { type: ItemType; className?: string }) {
  const p = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  switch (type) {
    case "model":
      return (
        <svg {...p}>
          <circle cx="5" cy="6" r="2" />
          <circle cx="5" cy="18" r="2" />
          <circle cx="19" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <path d="M7 6.8 10.2 11M7 17.2l3.2-4.2M14 12h3" />
        </svg>
      );
    case "library":
      return (
        <svg {...p}>
          <path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16" />
        </svg>
      );
    case "dataset":
      return (
        <svg {...p}>
          <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
          <path d="M4.5 5.5v6c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-6M4.5 11.5v7c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-7" />
        </svg>
      );
    case "demo":
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="14" rx="2.5" />
          <path d="m10.5 8.5 4 2.5-4 2.5zM8 21h8" />
        </svg>
      );
  }
}

export function Pill({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`rounded-md bg-fg/5 px-2 py-0.5 text-[11px] text-soft ${className}`}>{children}</span>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">
      {children}
    </div>
  );
}

export const LANGUAGE_COLOR: Record<string, string> = {
  python: "#3572A5",
  typescript: "#3178c6",
  javascript: "#f1e05a",
  rust: "#dea584",
  go: "#00ADD8",
  "c++": "#f34b7d",
  c: "#555555",
  julia: "#a270ba",
};

export function LanguageDot({ language }: { language: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-soft">
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full"
        style={{ background: LANGUAGE_COLOR[language.toLowerCase()] ?? "var(--color-gold-400)" }}
      />
      {language}
    </span>
  );
}

/** Code block with a copy button. */
export function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl border border-line bg-black/60 p-4 pr-16 font-mono text-xs leading-relaxed text-soft">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-soft hover:text-fg"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const LINK_LABEL: Record<string, string> = {
  huggingface: "Hugging Face",
  github: "GitHub",
  pypi: "PyPI",
  npm: "npm",
  docs: "Docs",
  paper: "Paper",
};

/** True when the item is still in the pipeline: its weights, repo or app aren't public yet. */
export const isComingSoon = isPreview;

/** Marks numbers that are placeholders until the model is trained and measured. */
export function SampleTag() {
  return (
    <span title="Placeholder until this checkpoint is trained and measured" className="rounded border border-gold-400/30 bg-gold-400/10 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-gold-300">
      Sample
    </span>
  );
}

/** Shown above a report or score table that carries sample numbers. */
export function SampleNotice({ what }: { what: string }) {
  return (
    <div role="note" className="rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-3 text-sm leading-relaxed text-gold-200">
      <strong className="font-semibold text-gold-100">Sample numbers.</strong> This checkpoint isn&apos;t trained yet, so {what} here {what.endsWith("s") ? "are" : "is"} a
      placeholder showing what the page will look like. Measured results replace it when the checkpoint ships.
    </div>
  );
}

const NOTICE: Record<string, string> = {
  checkpoint:
    "This checkpoint is still in the training pipeline, so its weights aren't published yet. Any scores and training details here are samples, not measurements; the download links and code snippets will work once it ships.",
  dataset:
    "This dataset is still being collected and cleaned, so it isn't published yet. The details here are a preview; the download links will work once it ships.",
  app: "This app isn't deployed yet. The live demo will open here once it's up.",
  library:
    "This library isn't released yet. The install command and quickstart are a preview and will work once it's published.",
};

/** Shown at the top of an unreleased item: what's here is a preview, and its links aren't live yet. */
export function ComingSoonNotice({ what }: { what: string }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-3 text-sm">
      <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-gold-400/20 text-xs text-gold-300">
        ◷
      </span>
      <p className="leading-relaxed text-gold-200">
        <strong className="font-semibold text-gold-100">In development.</strong> {NOTICE[what] ?? NOTICE.checkpoint}
      </p>
    </div>
  );
}

/** Row of outbound links; the first one is the primary button. Unreleased items show them as "Coming soon". */
export function LinkButtons({ links, comingSoon = false }: { links: Record<string, string | undefined>; comingSoon?: boolean }) {
  const sections = useSections();
  const entries = Object.entries(links).filter(([, url]) => url) as [string, string][];
  if (!entries.length) return null;
  if (comingSoon) {
    return (
      <div className="space-y-2 border-t border-line pt-6">
        <div className="flex flex-wrap gap-2">
          {entries.map(([name]) => (
            <span
              key={name}
              aria-disabled="true"
              title="Not published yet"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border border-dashed border-line-strong px-4 py-2 text-sm font-semibold text-muted"
            >
              {(name === "demo" ? sections.demo.label : LINK_LABEL[name]) ?? name}
              <span className="rounded bg-gold-400/15 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-gold-300">Soon</span>
            </span>
          ))}
        </div>
        <p className="text-xs text-muted">These links go live when it&apos;s published.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2 border-t border-line pt-6">
      {entries.map(([name, url], i) => (
        <a
          key={name}
          href={url}
          target="_blank"
          rel="noreferrer"
          className={
            i === 0
              ? "rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-fg hover:bg-brand-hover"
              : "rounded-full border border-line-strong px-4 py-2 text-sm font-semibold text-fg hover:bg-fg/5"
          }
        >
          {(name === "demo" ? sections.demo.label : LINK_LABEL[name]) ?? name} ↗
        </a>
      ))}
    </div>
  );
}

/** Heading + content block inside a drawer. */
export function DrawerSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/** A chip linking to another item's page; a plain click runs `onClick` instead (opens it in place). */
export function RelatedChip({
  type,
  id,
  label,
  onClick,
}: {
  type: ItemType;
  id: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <Link
      href={itemHref(type, id)}
      prefetch={false}
      onClick={openInPlace(onClick)}
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-soft transition hover:border-brand/40 hover:text-brand-hover"
    >
      <TypeIcon type={type} className="size-3.5 shrink-0 text-brand" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

/** Item page body: content on the left, facts and links in a sticky column on the right. */
export function PageColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-8">{main}</div>
      <aside className="min-w-0 space-y-8 lg:sticky lg:top-20 lg:self-start">{side}</aside>
    </div>
  );
}

export function ChipList({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((c) => (
        <span key={c} className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-xs text-brand-hover">
          {c}
        </span>
      ))}
    </div>
  );
}

export function StatTiles({ stats }: { stats: [string, string][] }) {
  return (
    <div className={`grid gap-3 ${stats.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
      {stats.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
          <div className="mt-1 truncate text-2xl font-semibold tabular-nums text-gold-300">{value}</div>
        </div>
      ))}
    </div>
  );
}

export function FactList({ facts }: { facts: [string, string | undefined][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
      {facts
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-0.5 truncate text-soft" title={v}>
              {v}
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** Side drawer: overlay, sticky header, Escape to close, focus return, scroll lock. */
/** Save / unsave the open item; asks visitors to sign in first. */
export function SaveButton({ type, id }: { type: ItemType; id: string }) {
  const { user, isSaved, toggleSaved } = useMember();
  const saved = isSaved(type, id);
  const [hint, setHint] = useState("");
  if (user === undefined) return null;
  if (!user) {
    return (
      <a
        href={`/login?next=${encodeURIComponent(itemHref(type, id))}`}
        className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted transition hover:text-fg"
        title="Sign in to save items"
      >
        ☆ Save
      </a>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={async () => {
        const r = await toggleSaved(type, id);
        setHint(r === "error" ? "Couldn't save" : r === "signed-out" ? "Sign in again" : "");
      }}
      title={hint || (saved ? "Remove from saved" : "Save to your account")}
      className={`rounded-lg border px-2.5 py-1 text-xs transition ${
        saved ? "border-gold-400/40 bg-gold-400/10 text-gold-300" : "border-line text-muted hover:text-fg"
      }`}
    >
      {saved ? "★ Saved" : "☆ Save"}
    </button>
  );
}

export function DrawerShell({
  type,
  title,
  subtitle,
  badge,
  scrollKey,
  itemId,
  hostedRepo,
  pageHref,
  onClose,
  children,
}: {
  /** The item's own page, linked from the header as "Open page" */
  pageHref?: string;
  /** `owner/name` of the repo on this site that holds the item's files */
  hostedRepo?: string;
  /** When this changes (another item opened in place), scroll back to the top */
  scrollKey?: string;
  type: ItemType;
  /** Public id of the item, for Save and "recently viewed" */
  itemId?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const typeLabel = useTypeLabel();
  const { recordView } = useMember();

  // Count a view when an item opens (signed-in visitors only; no-op otherwise)
  useEffect(() => {
    if (itemId) recordView(type, itemId);
  }, [type, itemId, recordView]);

  const closeRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    asideRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prevFocus?.focus();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm [animation:fade-in_200ms_ease_both]" onClick={onClose} />
      <aside ref={asideRef} className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col overflow-y-auto border-l border-line bg-surface shadow-2xl [animation:drawer-in_280ms_cubic-bezier(0.2,0.7,0.2,1)_both]">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-surface/95 px-6 py-5 backdrop-blur">
          <div className="min-w-0">
            <p className="mb-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-brand">
              <TypeIcon type={type} className="size-3.5" />
              {typeLabel[type]}
            </p>
            <div className="flex items-center gap-2">
              <h2 id="drawer-title" className="truncate text-xl font-semibold text-fg">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && <p className="mt-1 truncate font-mono text-xs text-muted">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
          {pageHref && (
            // A full load on purpose: the address bar already shows this URL while the drawer is open
            <a
              href={pageHref}
              title="Open the full page"
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-muted transition hover:border-brand/40 hover:text-fg"
            >
              Open page
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
              </svg>
            </a>
          )}
          {itemId && <SaveButton type={type} id={itemId} />}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-line px-2.5 py-1 text-muted transition hover:text-fg focus-visible:outline-2 focus-visible:outline-brand"
          >
            ✕
          </button>
          </div>
        </header>
        <div className="space-y-8 px-6 py-6">
          {hostedRepo && <HostedRepoLink repo={hostedRepo} />}
          {children}
        </div>
      </aside>
    </div>
  );
}

/** "Browse files" banner for an item whose files are hosted in a repo on this site. */
export function HostedRepoLink({ repo }: { repo: string }) {
  return (
    <a
      href={`/${repo}`}
      className="flex items-center gap-3 rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 text-sm transition hover:border-brand/60 hover:bg-brand/10"
    >
      <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-brand-hover" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-fg">Browse files</span>
        <span className="block truncate font-mono text-xs text-muted">{repo}</span>
      </span>
      <span className="text-brand-hover" aria-hidden="true">→</span>
    </a>
  );
}
