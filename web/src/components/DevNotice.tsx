"use client";

import { useSyncExternalStore } from "react";
import { site } from "@/config/site";

const KEY = "gg-dev-notice-closed";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
// Visible on the server and during hydration; hidden afterwards if this notice was closed before
const closedNow = () => {
  try {
    return localStorage.getItem(KEY) === site.devNotice.id;
  } catch {
    return false;
  }
};

const CSS = `
@keyframes gg-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
.gg-marquee { animation: gg-marquee 45s linear infinite; }
.gg-notice:hover .gg-marquee, .gg-notice:focus-within .gg-marquee { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .gg-marquee { animation: none; } }
`;

/** A slim scrolling notice above the header: the catalogue is still being built. */
export default function DevNotice() {
  const closed = useSyncExternalStore(subscribe, closedNow, () => false);
  const { show, items } = site.devNotice;
  if (!show || closed) return null;

  const run = (copy: number) => (
    <span aria-hidden={copy > 0 || undefined} className="flex shrink-0 items-center">
      {items.map((t, i) => (
        <span key={i} className="flex items-center whitespace-nowrap">
          <span className="px-6">{t}</span>
          <span aria-hidden="true" className="text-gold-400/60">◆</span>
        </span>
      ))}
    </span>
  );

  return (
    <div className="gg-notice relative z-50 flex h-8 items-center border-b border-gold-400/20 bg-gold-400/10 text-xs text-gold-200">
      <style>{CSS}</style>
      <span className="z-10 flex h-full shrink-0 items-center gap-1.5 bg-[color-mix(in_srgb,var(--color-ink)_80%,transparent)] px-3 font-semibold uppercase tracking-wider text-gold-300 backdrop-blur">
        <span aria-hidden="true" className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-gold-400 opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-gold-400" />
        </span>
        In development
      </span>
      <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_3%,#000_97%,transparent)]">
        <p className="sr-only">{items.join(". ")}.</p>
        <div className="gg-marquee flex w-max" aria-hidden="true">
          {run(0)}
          {run(1)}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(KEY, site.devNotice.id);
          } catch {}
          listeners.forEach((fn) => fn());
        }}
        aria-label="Close notice"
        className="z-10 grid h-full w-8 shrink-0 place-items-center text-gold-300/70 hover:text-gold-100"
      >
        ✕
      </button>
    </div>
  );
}
