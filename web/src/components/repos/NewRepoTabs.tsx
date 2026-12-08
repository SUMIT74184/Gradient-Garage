import Link from "next/link";

/** "Create" | "Import" switch at the top of /new and /new/import. */
export function NewRepoTabs({ active }: { active: "create" | "import" }) {
  const tabs = [
    { id: "create", href: "/new", label: "Create" },
    { id: "import", href: "/new/import", label: "Import" },
  ] as const;
  return (
    <nav aria-label="New repository" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={active === t.id ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-sm transition ${
            active === t.id ? "bg-fg/10 font-medium text-fg" : "text-muted hover:text-fg"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
