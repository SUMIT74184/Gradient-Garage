"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import CommandPalette from "@/components/CommandPalette";
import DatasetsSection from "@/components/DatasetsSection";
import DemosSection from "@/components/DemosSection";
import FineTunedSection from "@/components/FineTunedSection";
import HubDrawer from "@/components/HubDrawer";
import HubOverview from "@/components/HubOverview";
import Leaderboard from "@/components/Leaderboard";
import LibrariesSection from "@/components/LibrariesSection";
import ModelCatalog from "@/components/ModelCatalog";
import { useSiteContent } from "@/components/SiteContentProvider";
import { findSelection, parseItemPath, selectionHref } from "@/lib/itemRoutes";
import type { RerunSummary } from "@/lib/lab-types";
import type { Hub, MLModel, Selection } from "@/lib/types";

/**
 * Interactive sections share one detail drawer and the ⌘K palette.
 *
 * The open item lives in the URL: opening one pushes its page URL (/checkpoints/owner/name)
 * with the native History API, so the address bar can be shared, Back closes the drawer and
 * a refresh lands on the item's full page. The home page itself never navigates away.
 */
export default function Dashboard({ hub, reruns }: { hub: Hub; reruns?: RerunSummary }) {
  const pathname = usePathname();
  const { site } = useSiteContent();
  const selected = useMemo(() => {
    const p = parseItemPath(pathname);
    return p ? findSelection(hub, p.type, p.id) : null;
  }, [pathname, hub]);

  // Whether the drawer's URL was pushed by us (so Close can go Back instead of adding history)
  const pushed = useRef(false);
  useEffect(() => {
    if (!selected) pushed.current = false;
  }, [selected]);

  const open = useCallback((s: Selection) => {
    const url = selectionHref(s);
    if (parseItemPath(window.location.pathname)) {
      // Already open: related items swap in place, so Back still closes the drawer in one step
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
      pushed.current = true;
    }
  }, []);
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, "", "/");
  }, []);
  const selectModel = useCallback((m: MLModel) => open({ type: "model", item: m }), [open]);

  // The tab shows the open item's name
  useEffect(() => {
    if (!selected) return;
    const prev = document.title;
    document.title = `${selected.item.name} · ${site.name}`;
    return () => {
      document.title = prev;
    };
  }, [selected, site.name]);

  // Old deep links (/?open=model:owner/name) become the item's URL
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("open");
    if (!param) return;
    const [type, ...rest] = param.split(":");
    const known = ["model", "demo", "dataset", "library"].includes(type);
    const sel = known ? findSelection(hub, type as Selection["type"], rest.join(":")) : null;
    if (sel) window.history.replaceState(null, "", selectionHref(sel));
  }, [hub]);

  const demoModelIds = useMemo(
    () => new Set(hub.demos.flatMap((d) => d.models.map((m) => m.toLowerCase()))),
    [hub.demos],
  );

  return (
    <div className="relative mx-auto mt-12 w-full max-w-[1400px] space-y-16 px-4 text-sm md:px-6 lg:mt-16 lg:space-y-20 lg:px-8">
      {/* Ambient orange light behind the sections */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 md:-inset-x-40 -top-40 -z-10 h-[900px] bg-[radial-gradient(45%_45%_at_50%_50%,color-mix(in_srgb,var(--color-brand)_12%,transparent),transparent_100%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 md:-inset-x-40 top-[45%] -z-10 h-[900px] bg-[radial-gradient(35%_45%_at_20%_50%,color-mix(in_srgb,var(--color-brand)_8%,transparent),transparent_100%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 md:-inset-x-40 -bottom-40 -z-10 h-[900px] bg-[radial-gradient(35%_45%_at_75%_50%,color-mix(in_srgb,var(--color-brand)_10%,transparent),transparent_100%)]" />

      <HubOverview hub={hub} />
      <ModelCatalog models={hub.models} demoModelIds={demoModelIds} onSelect={selectModel} />
      <DemosSection demos={hub.demos} models={hub.models} onSelect={open} />
      <FineTunedSection models={hub.models} onSelect={selectModel} />
      <Leaderboard models={hub.models} reruns={reruns} onSelect={selectModel} />
      <DatasetsSection datasets={hub.datasets} models={hub.models} onSelect={open} />
      <LibrariesSection libraries={hub.libraries} onSelect={open} />

      <HubDrawer selection={selected} hub={hub} onSelect={open} onClose={close} />
      <CommandPalette hub={hub} onSelect={open} />
    </div>
  );
}
