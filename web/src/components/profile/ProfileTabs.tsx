import Link from "next/link";
import type { ProfileTab } from "@/lib/profile-types";
import { BookIcon, RepoIcon, StarIcon } from "./icons";

/** Overview / Repositories / Stars, with counts. Links, so each tab has its own URL. */
export default function ProfileTabs({ username, active, repos, stars }: { username: string; active: ProfileTab; repos: number; stars: number | null }) {
  const tabs = [
    { id: "overview", label: "Overview", icon: <BookIcon />, href: `/${username}` },
    { id: "repositories", label: "Repositories", icon: <RepoIcon />, href: `/${username}?tab=repositories`, count: repos },
    { id: "stars", label: "Stars", icon: <StarIcon />, href: `/${username}?tab=stars`, count: stars },
  ] as const;
  return (
    <nav aria-label="Profile" className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const on = t.id === active;
        return (
          <Link
            key={t.id}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`relative inline-flex shrink-0 items-center gap-2 px-3 py-2.5 text-sm transition-colors ${
              on ? "font-medium text-fg" : "text-muted hover:text-fg"
            }`}
          >
            <span className={on ? "text-brand" : ""}>{t.icon}</span>
            {t.label}
            {"count" in t && t.count !== null && <span className="rounded-full bg-fg/10 px-2 text-xs tabular-nums text-soft">{t.count}</span>}
            {on && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
          </Link>
        );
      })}
    </nav>
  );
}
