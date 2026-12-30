import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import LiveRun from "@/components/lab/LiveRun";
import { Loading, Offline } from "@/components/lab/ui";
import { getHub } from "@/lib/hub";
import { getRun } from "@/lib/lab";

// undefined: the API didn't answer; null: no such run
const load = cache((slug: string) => getRun(slug).catch(() => undefined));

export async function generateMetadata({ params }: PageProps<"/lab/live/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const run = await load(slug);
  if (!run) return { title: "Training run", robots: { index: false } };
  const description = run.description || `${run.metricName} over ${run.totalSteps?.toLocaleString("en-US") ?? "the"} training steps, with every note taken along the way.`;
  const image = `/og/run/${run.slug}`;
  return {
    title: run.title,
    description,
    alternates: { canonical: `/lab/live/${run.slug}` },
    openGraph: { title: run.title, description, type: "website", images: [{ url: image, width: 1200, height: 630, alt: run.title }] },
    twitter: { card: "summary_large_image", title: run.title, description, images: [image] },
  };
}

async function OneRun({ params }: Pick<PageProps<"/lab/live/[slug]">, "params">) {
  const { slug } = await params;
  const [run, hub] = await Promise.all([load(slug), getHub()]);
  if (run === null) notFound();
  return run ? <LiveRun key={run.slug} initial={run} modelName={hub.models.find((m) => m.id === run.modelSlug)?.name ?? null} /> : <Offline what="This run" />;
}

export default function RunPage({ params }: PageProps<"/lab/live/[slug]">) {
  return (
    <div className="space-y-6">
      <Link href="/lab/live" className="text-sm text-muted hover:text-brand-hover">
        ← All runs
      </Link>
      <Suspense fallback={<Loading />}>
        <OneRun params={params} />
      </Suspense>
    </div>
  );
}
