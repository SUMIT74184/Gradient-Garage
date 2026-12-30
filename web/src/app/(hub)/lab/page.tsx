import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LabHeader, Loading, RunStatusPill, Sparkline } from "@/components/lab/ui";
import { LAB_PAGES } from "@/config/lab";
import { getHub } from "@/lib/hub";
import { getBlindResults, getFindings, getRuns } from "@/lib/lab";
import { withUnit } from "@/lib/labFormat";
import { measuredOnly } from "@/lib/preview";

export const metadata: Metadata = {
  title: "The Lab",
  description: "Watch models train, read what failed, re-run our scores and test the models yourself.",
  alternates: { canonical: "/lab" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

async function Overview() {
  await connection();
  const [hub, runs, findings, blind] = await Promise.all([
    getHub(),
    getRuns().catch(() => null),
    getFindings({}).catch(() => null),
    getBlindResults().catch(() => null),
  ]);
  const scores = measuredOnly(hub.models).reduce((n, m) => n + (m.benchmarks?.length ?? 0), 0);
  const live = runs?.filter((r) => r.status === "live" && !r.silent).length ?? 0;
  const facts: Record<string, string | null> = {
    "/lab/live": runs && (live ? `${live} live now` : plural(runs.length, "run")),
    "/lab/failures": findings && plural(findings.counts.failed, "failure"),
    "/lab/reproduced": plural(scores, "score") + " to check",
    "/lab/blind-test": blind && plural(blind.reduce((n, b) => n + b.votes, 0), "vote"),
    "/lab/browser": null,
    "/lab/indic": null,
  };

  return (
    <div className="space-y-10">
      <ul className="divide-y divide-line border-y border-line">
        {LAB_PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="group grid gap-x-8 gap-y-1 py-5 transition-colors hover:bg-fg/3 sm:grid-cols-[14rem_minmax(0,1fr)_auto] sm:items-baseline sm:px-3">
              <span className="text-lg font-semibold text-fg group-hover:text-brand-hover">{p.label}</span>
              <span className="leading-relaxed text-soft">{p.text}</span>
              <span className="text-sm tabular-nums text-muted">{facts[p.href]}</span>
            </Link>
          </li>
        ))}
      </ul>

      {!!runs?.length && (
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-fg">Latest runs</h2>
            <Link href="/lab/live" className="text-sm text-muted hover:text-brand-hover">
              See all →
            </Link>
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {runs.slice(0, 3).map((r) => (
              <li key={r.slug}>
                <Link href={`/lab/live/${r.slug}`} className="block h-full rounded-xl border border-line bg-surface p-4 transition hover:border-brand/40">
                  <Sparkline points={r.spark} className="h-14 w-full" />
                  <span className="mt-3 flex items-start justify-between gap-3">
                    <span className="min-w-0 font-medium text-fg">{r.title}</span>
                    {r.status !== "finished" && <RunStatusPill run={r} />}
                  </span>
                  {r.finalScore !== null && (
                    <span className="mt-1 block text-sm tabular-nums text-muted">
                      {r.metricName} {withUnit(r.finalScore, r.metricUnit)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function LabPage() {
  return (
    <div className="space-y-10">
      <LabHeader title="The Lab">Most model pages only show what worked. Here you can watch a model train, read what failed, re-run our scores and judge the results yourself.</LabHeader>
      <Suspense fallback={<Loading />}>
        <Overview />
      </Suspense>
    </div>
  );
}
