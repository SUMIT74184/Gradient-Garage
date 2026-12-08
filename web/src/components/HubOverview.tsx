import { TypeIcon, type ItemType } from "@/components/ui";
import { useSections } from "@/components/SiteContentProvider";
import { SECTION_ORDER, href } from "@/config/sections";
import type { Hub } from "@/lib/types";

/** Catalog shortcuts with live counts. */
export default function HubOverview({ hub }: { hub: Hub }) {
  const sections = useSections();
  const counts: Record<ItemType, number> = {
    model: hub.models.length,
    library: hub.libraries.length,
    dataset: hub.datasets.length,
    demo: hub.demos.length,
  };

  return (
    <nav aria-label="Hub sections" className="grid gap-px overflow-hidden rounded-2xl border border-line-strong bg-line-strong min-[360px]:grid-cols-2 lg:grid-cols-4">
      {SECTION_ORDER.map((type) => (
        <a key={type} href={href(type)} className="group flex min-w-0 flex-col bg-surface p-5 transition-colors hover:bg-surface-2 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand lg:p-7">
          <span className="flex items-center justify-between">
            <TypeIcon type={type} className="size-6 text-brand-hover" />
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full border border-line-strong text-soft transition-colors group-hover:border-brand/60 group-hover:text-brand-hover">↓</span>
          </span>
          <span className="display mt-5 text-4xl leading-none tabular-nums text-fg sm:text-5xl">{counts[type]}</span>
          <span className="mt-3 text-base font-semibold text-fg">{sections[type].label}</span>
          <span className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">{sections[type].blurb}</span>
        </a>
      ))}
    </nav>
  );
}
