"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setStar } from "@/app/(hub)/actions";
import { useMember } from "@/components/MemberProvider";
import { BranchIcon, StarIcon } from "@/components/repos/ui";
import { encPath } from "@/lib/repos-shared";

function useDismiss(open: boolean, setOpen: (v: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open, setOpen]);
  return ref;
}

const btn =
  "inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-fg transition hover:bg-fg/10 disabled:opacity-50";

export function StarButton({ owner, name, starred: initial, count: initialCount }: { owner: string; name: string; starred: boolean; count: number }) {
  const { user } = useMember();
  const router = useRouter();
  const [starred, setStarred] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={starred}
      onClick={() => {
        if (!user) return router.push(`/login?next=/${owner}/${name}`);
        const next = !starred;
        setStarred(next);
        setCount((c) => c + (next ? 1 : -1));
        start(async () => {
          const res = await setStar(owner, name, next);
          if (res.ok) setCount(res.data.stars);
          else {
            setStarred(!next);
            setCount((c) => c + (next ? -1 : 1));
          }
        });
      }}
      className={btn}
    >
      <StarIcon className={`size-4 ${starred ? "text-gold-300" : ""}`} filled={starred} />
      {starred ? "Starred" : "Star"}
      <span className="rounded-full bg-fg/10 px-1.5 text-xs tabular-nums text-soft">{count}</span>
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="shrink-0 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-soft transition hover:text-fg"
      aria-label={label}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** "Code" menu: HTTPS clone URL and Download ZIP. */
export function CloneMenu({ cloneUrl, zipUrl, isPrivate }: { cloneUrl: string; zipUrl: string; isPrivate: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, setOpen);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg transition hover:bg-brand-hover"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
        </svg>
        Code
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 w-[min(92vw,420px)] rounded-xl border border-line bg-surface p-4 shadow-2xl">
          <p className="text-sm font-semibold text-fg">Clone with HTTPS</p>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-ink/60 py-1 pl-3 pr-1">
            <code className="min-w-0 flex-1 truncate font-mono text-xs text-soft">{cloneUrl}</code>
            <CopyButton text={cloneUrl} label="Copy clone URL" />
          </div>
          <p className="mt-2 text-xs text-muted">
            {isPrivate ? "Private: sign in with an " : "To push, use an "}
            <Link href="/account#tokens" className="text-brand-hover hover:underline">
              access token
            </Link>{" "}
            as your password.
          </p>
          <a href={zipUrl} className="mt-3 flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-soft transition hover:bg-fg/5 hover:text-fg">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
            Download ZIP
          </a>
        </div>
      )}
    </div>
  );
}

/** Branch / tag picker that keeps the current view and path. */
export function RefSwitcher({
  fullName,
  current,
  branches,
  tags,
  view,
  path,
}: {
  fullName: string;
  current: string;
  branches: string[];
  tags: string[];
  view: "tree" | "blob" | "commits";
  path: string;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"branches" | "tags">(tags.includes(current) && !branches.includes(current) ? "tags" : "branches");
  const [filter, setFilter] = useState("");
  const ref = useDismiss(open, setOpen);
  const list = (tab === "branches" ? branches : tags).filter((r) => r.toLowerCase().includes(filter.toLowerCase()));
  const label = current.length === 40 ? current.slice(0, 7) : current;
  const href = (r: string) => `/${fullName}/${view}/${encPath(r)}${path ? `/${encPath(path)}` : ""}`;
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={btn}>
        <BranchIcon className="size-4 text-muted" />
        <span className="max-w-48 truncate font-mono text-xs">{label}</span>
        <svg viewBox="0 0 24 24" className="size-3.5 text-muted" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-11 z-30 w-72 rounded-xl border border-line bg-surface p-2 shadow-2xl">
          <input
            autoFocus
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Find a branch or tag"
            className="w-full rounded-lg border border-line bg-ink/60 px-2.5 py-1.5 text-sm text-fg outline-none focus:border-brand/60"
          />
          <div className="mt-2 flex gap-1 border-b border-line text-xs">
            {(["branches", "tags"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 px-2 py-1.5 capitalize ${tab === t ? "border-brand text-fg" : "border-transparent text-muted hover:text-fg"}`}
              >
                {t} ({t === "branches" ? branches.length : tags.length})
              </button>
            ))}
          </div>
          <ul className="mt-1 max-h-64 overflow-y-auto">
            {list.length === 0 && <li className="px-2 py-3 text-center text-xs text-muted">Nothing found</li>}
            {list.map((r) => (
              <li key={r}>
                <Link
                  href={href(r)}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 font-mono text-xs hover:bg-fg/5 ${r === current ? "text-brand-hover" : "text-soft"}`}
                >
                  <span className="w-3">{r === current ? "✓" : ""}</span>
                  <span className="truncate">{r}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
