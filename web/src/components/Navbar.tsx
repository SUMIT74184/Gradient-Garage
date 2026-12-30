"use client";

import { OPEN_SEARCH_EVENT } from "@/components/CommandPalette";
import AccountMenu from "@/components/AccountMenu";
import DevNotice from "@/components/DevNotice";
import NewMenu from "@/components/NewMenu";
import { useSiteContent } from "@/components/SiteContentProvider";
import { usePathname, useRouter } from "next/navigation";
import { href } from "@/config/sections";

/** Brand mark: a loss curve with the ball settled at its minimum. Mirrors src/app/icon.svg. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" className="shrink-0">
      <rect width="32" height="32" rx="7" className="fill-brand" />
      <path
        d="M7 6.5C8.5 18 12 23.5 17.5 23.5C21.5 23.5 24 21.5 25.5 18"
        fill="none"
        strokeWidth="2.75"
        strokeLinecap="round"
        className="stroke-brand-fg"
      />
      <circle cx="17.5" cy="18.4" r="3" className="fill-brand-fg" />
    </svg>
  );
}

export default function Navbar() {
  const { site, sections: S } = useSiteContent();
  // Section links are anchors on the home page; from any other page they go home first
  const base = usePathname() === "/" ? "" : "/";
  const router = useRouter();
  const LINKS = [
    { href: base + href("model"), label: S.model.label },
    { href: base + href("demo"), label: S.demo.label },
    { href: `${base}#fine-tuned`, label: "Fine-tunes", wide: true },
    { href: `${base}#leaderboard`, label: "Leaderboard", wide: true },
    { href: base + href("dataset"), label: S.dataset.label },
    { href: base + href("library"), label: S.library.label },
    { href: "/lab", label: "Lab" },
    { href: "/explore", label: "Explore" },
    { href: "/people", label: "People" },
  ];
  return (
    <>
    {/* Scrolls away above the sticky header */}
    <DevNotice />
    <header className="sticky top-0 z-40 h-14">
      <div className="border-b border-line bg-ink/70 backdrop-blur-lg">
        <nav className="mx-auto flex h-14 w-full max-w-[1400px] items-center px-4">
          <a href={base ? "/" : "#"} className="inline-flex items-center gap-2.5">
            <Logo />
            <span className="display text-lg text-fg">
              {site.name}
              <span className="hidden font-normal text-muted 2xl:inline"></span>
            </span>
          </a>
          <ul className="flex items-center gap-1 px-6 text-sm text-muted max-lg:hidden">
            {LINKS.map((l) => (
              <li key={l.href} className={l.wide ? "max-xl:hidden" : undefined}>
                <a href={l.href} className="rounded-md px-2.5 py-1.5 transition-colors hover:bg-surface-2 hover:text-fg">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="ms-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => (base ? router.push("/?search=1") : window.dispatchEvent(new Event(OPEN_SEARCH_EVENT)))}
              className="inline-flex w-[200px] items-center gap-2 rounded-full border border-line bg-surface-2/50 p-1.5 ps-2.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg max-md:w-auto"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span className="max-md:sr-only">Search</span>
              <span className="ms-auto inline-flex gap-0.5 max-md:hidden">
                <kbd className="rounded-md border border-line bg-ink px-1.5">⌘</kbd>
                <kbd className="rounded-md border border-line bg-ink px-1.5">K</kbd>
              </span>
            </button>
            <a
              href={site.githubUrl}
              target="_blank"
              rel="noopener"
              aria-label="GitHub"
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <GitHubIcon className="size-5" />
            </a>
            <NewMenu />
            <AccountMenu />
          </div>
        </nav>
      </div>
    </header>
    </>
  );
}

export function GitHubIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}
