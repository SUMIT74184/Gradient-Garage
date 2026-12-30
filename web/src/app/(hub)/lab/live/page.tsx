import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty, LabHeader, Loading, Offline, RunStatusPill, Sparkline } from "@/components/lab/ui";
import { CodeBlock } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { getRuns } from "@/lib/lab";
import { runTime, withUnit } from "@/lib/labFormat";
import type { RunSummary } from "@/lib/lab-types";

export const metadata: Metadata = {
  title: "Live training",
  description: "Watch loss, machine load and notes while a model trains, and guess its final score.",
  alternates: { canonical: "/lab/live" },
};

const CLIENT = `from gg_live import LiveRun   # clients/gg_live.py, one file, no dependencies

run = LiveRun.start("Whisper Small Hindi, run 1", metric="WER", unit="%",
                    lower_is_better=True, total_steps=5000)
run.log(step, train_loss=0.42)
run.note("failed", "Learning rate 1e-3 diverged after 200 steps")
run.finish(score=18.2)`;

async function AllRuns() {
  await connection();
  const runs = await getRuns().catch(() => null);
  const active = runs?.filter((r) => r.status === "live" || r.status === "scheduled") ?? [];
  const past = runs?.filter((r) => r.status !== "live" && r.status !== "scheduled") ?? [];
  if (!runs) return <Offline what="Training runs" />;
  return (
    <div className="space-y-10">
      <section>
        <h2 className="sr-only">Now</h2>
        {active.length ? <Runs runs={active} /> : <Empty title="Nothing is training right now">Finished runs are below, with their full curves and notes.</Empty>}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold text-fg">Finished runs</h2>
          <Runs runs={past} />
        </section>
      )}
    </div>
  );
}

export default function LivePage() {
  return (
    <div className="space-y-10">
      <LabHeader title="Live training">Loss, machine load and notes stream here while a model trains. Until a run is half done, you can guess its final score.</LabHeader>
      <Suspense fallback={<Loading />}>
        <AllRuns />
      </Suspense>
      <section className="max-w-3xl">
        <h2 className="text-lg font-semibold text-fg">Stream a run from your script</h2>
        <p className="mb-3 mt-1 text-sm leading-relaxed text-soft">
          Team members can publish a run with an access token. It also plugs into Hugging Face&apos;s Trainer as a callback, and a lost connection never stops the training.
        </p>
        <CodeBlock code={CLIENT} />
      </section>
    </div>
  );
}

function Runs({ runs }: { runs: RunSummary[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {runs.map((r) => (
        <li key={r.slug}>
          <Link href={`/lab/live/${r.slug}`} className="grid items-center gap-x-6 gap-y-2 px-4 py-3.5 transition hover:bg-surface-2 sm:grid-cols-[minmax(0,1fr)_9rem_11rem] sm:px-5">
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium text-fg">{r.title}</span>
                {r.status !== "finished" && <RunStatusPill run={r} />}
              </span>
              <span className="mt-0.5 block text-sm text-muted">
                {[
                  r.startedAt && formatDate(r.startedAt),
                  r.lastStep > 0 && `${r.lastStep.toLocaleString("en-US")} steps`,
                  r.finishedAt && runTime(r),
                  r.guessCount > 0 && `${r.guessCount} ${r.guessCount === 1 ? "guess" : "guesses"}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </span>
            <Sparkline points={r.spark} className="h-9 w-full max-sm:hidden" />
            <span className="sm:text-right">
              {r.finalScore !== null && <span className="text-lg font-semibold tabular-nums text-fg">{withUnit(r.finalScore, r.metricUnit)}</span>}
              <span className="block text-xs text-muted max-sm:ml-2 max-sm:inline">{r.metricName}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
