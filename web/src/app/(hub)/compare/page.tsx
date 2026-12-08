import type { Metadata } from "next";
import { Suspense } from "react";
import ComparePage from "@/components/ComparePage";
import { getSiteContent } from "@/lib/content";
import { getHub } from "@/lib/hub";
import { MAX_COMPARE } from "@/lib/compare";

export async function generateMetadata(): Promise<Metadata> {
  "use cache";
  const { site } = await getSiteContent();
  return { title: `Compare checkpoints · ${site.name}`, description: "Benchmarks, training cost and hardware needs, side by side." };
}

/** /compare?m=owner/a&m=owner/b: the selection comes from the URL (request data), so it streams in. */
export default function Page({ searchParams }: PageProps<"/compare">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-fg/5" aria-busy="true" />}>
      <Compare searchParams={searchParams} />
    </Suspense>
  );
}

async function Compare({ searchParams }: { searchParams: PageProps<"/compare">["searchParams"] }) {
  const [sp, hub] = await Promise.all([searchParams, getHub()]);
  const wanted = [sp.m ?? []].flat().map((s) => s.toLowerCase());
  const initial = wanted
    .map((id) => hub.models.find((m) => m.id.toLowerCase() === id)?.id)
    .filter((id): id is string => !!id)
    .slice(0, MAX_COMPARE);
  return <ComparePage hub={hub} initial={[...new Set(initial)]} />;
}
