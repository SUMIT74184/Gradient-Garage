"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LAB_PAGES } from "@/config/lab";

/** Tabs across the Lab's pages. */
export default function LabNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Lab" className="-mx-4 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
      <ul className="flex gap-1">
        {[{ href: "/lab", label: "The Lab" }, ...LAB_PAGES].map((p) => {
          const active = p.href === "/lab" ? pathname === "/lab" : pathname.startsWith(p.href);
          return (
            <li key={p.href} className="shrink-0">
              <Link
                href={p.href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px inline-block border-b-2 px-3 py-2.5 text-sm transition ${active ? "border-brand font-medium text-fg" : "border-transparent text-muted hover:text-fg"}`}
              >
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
