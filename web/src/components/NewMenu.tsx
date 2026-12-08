"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMember } from "@/components/MemberProvider";

/** "+" in the header for signed-in members: create a repository or import one. */
export default function NewMenu() {
  const { user } = useMember();
  const [open, setOpen] = useState(false);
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
  }, [open]);

  if (!user) return null;
  const item = "flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm text-soft transition hover:bg-fg/5 hover:text-fg";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Create or import a repository"
        className="inline-flex items-center gap-0.5 rounded-md border border-line px-1.5 py-1 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
        <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-2xl">
          <Link role="menuitem" href="/new" className={item} onClick={() => setOpen(false)}>
            <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
            <span>
              <span className="block text-fg">New repository</span>
              <span className="block text-xs text-muted">Start empty or with a README</span>
            </span>
          </Link>
          <Link role="menuitem" href="/new/import" className={item} onClick={() => setOpen(false)}>
            <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              <span className="block text-fg">Import repository</span>
              <span className="block text-xs text-muted">From GitHub, GitLab or Hugging Face</span>
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
