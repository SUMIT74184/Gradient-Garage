import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ItemPage from "@/components/ItemPage";
import { getSiteContent } from "@/lib/content";
import { getHub } from "@/lib/hub";
import { findSelection, idFromSegments, itemHref } from "@/lib/itemRoutes";
import { getReruns } from "@/lib/lab";
import { isPreview } from "@/lib/preview";
import { SITE_URL } from "@/lib/siteUrl";
import { tryItEnabled } from "@/lib/tryIt";
import type { Selection } from "@/lib/types";

/* Shared by the four item routes: /checkpoints, /playground, /corpus and /toolkit/[...id]. */

type ItemType = Selection["type"];
type Params = Promise<{ id: string[] }>;

async function load(type: ItemType, params: Params) {
  const [{ id }, hub] = await Promise.all([params, getHub()]);
  return { hub, selection: findSelection(hub, type, idFromSegments(id)) };
}

export async function itemMetadata(type: ItemType, params: Params): Promise<Metadata> {
  const [{ selection }, { site }] = await Promise.all([load(type, params), getSiteContent()]);
  if (!selection) return { title: `Not found · ${site.name}`, robots: { index: false } };
  const { item } = selection;
  const title = `${item.name} · ${site.name}`;
  // Checkpoints get their own share card; the other pages use the site's
  const image = type === "model" ? `/og/model/${item.id}` : "/og";
  return {
    title,
    description: item.description,
    alternates: { canonical: itemHref(type, item.id) },
    openGraph: { title, description: item.description, siteName: site.name, type: "website", images: [{ url: image, width: 1200, height: 630, alt: item.name }] },
    twitter: { card: "summary_large_image", title, description: item.description, images: [image] },
  };
}

/** The page streams in behind a skeleton, so navigating to an item is instant (params are request data). */
export default function ItemRoute({ type, params }: { type: ItemType; params: Params }) {
  return (
    <Suspense fallback={<ItemSkeleton />}>
      <Item type={type} params={params} />
    </Suspense>
  );
}

async function Item({ type, params }: { type: ItemType; params: Params }) {
  const { hub, selection } = await load(type, params);
  if (!selection) notFound();
  // Without a token, "Try it" is hidden; in development a note says how to switch it on
  const tryIt = tryItEnabled() ? "on" : process.env.NODE_ENV === "development" ? "setup" : "off";
  const lab = selection.type === "model" && !isPreview(selection.item) ? { reruns: await getReruns(selection.item.id), siteUrl: SITE_URL } : undefined;
  return <ItemPage selection={selection} hub={hub} tryIt={tryIt} lab={lab} />;
}

function ItemSkeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-busy="true">
      <div className="h-4 w-64 rounded bg-fg/5" />
      <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <div className="space-y-3">
          <div className="h-3 w-24 rounded bg-fg/10" />
          <div className="h-9 w-80 max-w-full rounded bg-fg/10" />
          <div className="h-4 w-56 rounded bg-fg/5" />
        </div>
        <div className="aspect-[25/6] w-full rounded-lg bg-fg/5" />
      </div>
      <div className="grid gap-10 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-72 rounded-xl bg-fg/5" />
        <div className="h-72 rounded-xl bg-fg/5" />
      </div>
    </div>
  );
}
