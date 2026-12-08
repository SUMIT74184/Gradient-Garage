"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSections } from "@/components/SiteContentProvider";
import { SECTIONS, SECTION_ORDER, href as sectionAnchor, type SectionKey } from "@/config/sections";

/** The section a missing URL belongs to (/checkpoints/…, /toolkit/…), if any. */
function sectionOf(path: string): SectionKey | null {
  const first = path.split("/")[1];
  return SECTION_ORDER.find((k) => SECTIONS[k].id === first) ?? null;
}

/** A training curve that diverges: loss falls, then shoots off the top of the chart. */
function DivergedCurve() {
  return (
    <svg viewBox="0 0 400 260" aria-hidden="true" className="w-full max-w-md">
      <defs>
        <linearGradient id="nf-fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[40, 90, 140, 190].map((y) => (
        <line key={y} x1="36" x2="384" y1={y} y2={y} strokeWidth="1" className="stroke-fg/8" />
      ))}
      <line x1="36" x2="384" y1="226" y2="226" strokeWidth="1" className="stroke-fg/20" />
      <text x="36" y="248" className="fill-muted font-mono text-[11px]">step</text>
      <text x="30" y="44" textAnchor="end" className="fill-muted font-mono text-[11px]">loss</text>

      {/* The run: a healthy descent, a wobble, then the spike */}
      <g className="text-brand">
        <path d="M40 60 C80 120 110 160 160 176 S220 190 246 186 C258 184 262 196 270 188 C282 176 288 120 300 20 L300 226 L40 226 Z" fill="url(#nf-fade)" />
        <path
          d="M40 60 C80 120 110 160 160 176 S220 190 246 186 C258 184 262 196 270 188 C282 176 288 120 300 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M300 20 L306 -10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2 6" />
      </g>

      {/* The ball that was resting in the minimum, launched out of the chart */}
      <g>
        <path d="M318 34 l14 -10 M322 46 l16 -8 M314 24 l12 -12" strokeWidth="1.5" strokeLinecap="round" className="stroke-fg/25" />
        <circle cx="350" cy="16" r="8" strokeWidth="2" className="fill-brand stroke-surface" />
      </g>

      {/* Where it should have stopped */}
      <circle cx="246" cy="186" r="4" strokeWidth="1.5" strokeDasharray="2 2" className="fill-none stroke-fg/40" />

      <g transform="translate(196 92)">
        <rect width="86" height="26" rx="6" className="fill-surface-2 stroke-line-strong" strokeWidth="1" />
        <text x="43" y="17" textAnchor="middle" className="fill-fg font-mono text-[12px] font-semibold">
          loss = NaN
        </text>
      </g>
    </svg>
  );
}

export default function NotFoundBody() {
  const path = usePathname() ?? "/";
  const sections = useSections();
  const section = sectionOf(path);
  const label = section && sections[section].label;

  return (
    <div className="grid w-full items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brand">Error 404 · run diverged</p>
        <h1 className="display mt-3 text-4xl font-semibold text-fg md:text-5xl">This page doesn&apos;t exist.</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-soft">
          {section ? (
            <>
              Nothing in {label} is published at <code className="break-all rounded bg-fg/5 px-1.5 py-0.5 font-mono text-sm text-fg">{path}</code>.
              It may have been renamed, unpublished, or the link has a typo.
            </>
          ) : (
            <>
              There&apos;s nothing at <code className="break-all rounded bg-fg/5 px-1.5 py-0.5 font-mono text-sm text-fg">{path}</code>. The link may be
              old, or the address mistyped.
            </>
          )}
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link href={section ? `/${sectionAnchor(section)}` : "/"} className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-fg hover:bg-brand-hover">
            {section ? `Browse ${label}` : "Back to home"}
          </Link>
          {section && (
            <Link href="/" className="rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold text-fg hover:bg-fg/5">
              Back to home
            </Link>
          )}
          <Link href="/explore" className="rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold text-fg hover:bg-fg/5">
            Explore repositories
          </Link>
        </div>

        <div className="mt-10 border-t border-line pt-6">
          <p className="text-xs text-muted">Or jump to</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {SECTION_ORDER.map((k) => (
              <li key={k}>
                <Link href={`/${sectionAnchor(k)}`} className="inline-flex rounded-lg border border-line px-3 py-1.5 text-sm text-soft hover:border-brand/40 hover:text-fg">
                  {sections[k].label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/people" className="inline-flex rounded-lg border border-line px-3 py-1.5 text-sm text-soft hover:border-brand/40 hover:text-fg">
                People
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="flex justify-center md:justify-end">
        <DivergedCurve />
      </div>
    </div>
  );
}
