"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function RepoTabs({ fullName, canWrite, canDelete }: { fullName: string; canWrite: boolean; canDelete: boolean }) {
  const path = usePathname();
  const rest = decodeURIComponent(path).slice(fullName.length + 1).split("/")[1] ?? "";
  const active = rest === "commits" || rest === "commit" ? "commits" : rest === "settings" ? "settings" : "code";
  const tabs = [
    { id: "code", label: "Files", href: `/${fullName}` },
    { id: "commits", label: "Commits", href: `/${fullName}/commits` },
    ...(canWrite || canDelete ? [{ id: "settings", label: "Settings", href: `/${fullName}/settings` }] : []),
  ];
  return (
    <nav aria-label="Repository" className="-mb-px flex gap-1 overflow-x-auto text-sm">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={active === t.id ? "page" : undefined}
          className={`border-b-2 px-3 py-2 transition ${active === t.id ? "border-brand text-fg" : "border-transparent text-muted hover:border-line-strong hover:text-fg"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
