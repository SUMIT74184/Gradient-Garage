import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReproducibleBadge } from "@/components/model/EvalsPanel";
import { LabHeader, Loading } from "@/components/lab/ui";
import { formatDate, formatScore } from "@/lib/format";
import { getHub } from "@/lib/hub";
import { itemHref } from "@/lib/itemRoutes";
import { getAllReruns } from "@/lib/lab";
import { num } from "@/lib/labFormat";
import { measuredOnly } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Reproduced scores",
  description: "Every measured score with the command behind it, and how many people re-ran it and got the same result.",
  alternates: { canonical: "/lab/reproduced" },
};

async function Scores() {
  await connection();
  const [hub, reruns] = await Promise.all([getHub(), getAllReruns()]);
  const rows = measuredOnly(hub.models).flatMap((m) => (m.benchmarks ?? []).map((b) => ({ m, b, s: reruns?.summary[m.id]?.[b.name] })));
  return (
    <div className="space-y-8">
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Checkpoint</th>
              <th className="px-4 py-2 font-medium">Benchmark</th>
              <th className="px-4 py-2 text-right font-medium">Published score</th>
              <th className="px-4 py-2 font-medium">Re-runs</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ m, b, s }) => (
              <tr key={`${m.id}:${b.name}`} className="border-t border-line">
                <td className="px-4 py-3 font-medium text-fg">{m.name}</td>
                <td className="px-4 py-3 text-soft">
                  {b.name}
                  {b.lowerIsBetter && <span className="text-xs text-muted"> (lower is better)</span>}
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums text-fg">{formatScore(b.score, b.unit)}</td>
                <td className="px-4 py-3">
                  <RerunCount s={s} />
                </td>
                <td className="px-4 py-3 text-right">
                  {b.command?.trim() ? (
                    <Link href={`${itemHref("model", m.id)}#evals`} className="whitespace-nowrap text-brand-hover hover:underline">
                      Re-run it →
                    </Link>
                  ) : (
                    <span className="text-xs text-muted">No command yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <ReproducibleBadge /> means the command is published. The re-run count is separate: it only includes people outside our team.
      </p>
      {!!reruns?.items.length && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-fg">Latest re-runs</h2>
          <ul className="divide-y divide-line border-y border-line">
            {reruns.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-sm">
                <span className="text-soft">
                  {r.by ? (
                    <Link href={`/${r.by}`} className="text-fg hover:text-brand-hover">
                      {r.by}
                    </Link>
                  ) : (
                    "A member"
                  )}
                  {r.byTeam && " (our team)"} got <span className="font-semibold tabular-nums text-fg">{num(r.score)}</span> on {r.modelName}, {r.benchmark}{" "}
                  <span className="text-muted">
                    ({r.matches ? "matches" : "doesn't match"} {num(r.publishedScore)})
                  </span>
                </span>
                <span className="text-xs text-muted">{formatDate(r.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function RerunCount({ s }: { s?: { reruns: number; matching: number; maxDifference: number } }) {
  if (!s) return <span className="text-muted">None yet</span>;
  return (
    <span className="text-soft">
      <span className="font-medium text-emerald-300">
        {s.matching} of {s.reruns}
      </span>{" "}
      matched{s.matching > 0 && `, within ±${num(s.maxDifference)}`}
    </span>
  );
}

export default function ReproducedPage() {
  return (
    <div className="space-y-8">
      <LabHeader title="Reproduced scores">
        Each score comes with the exact command that produced it. Run it yourself, send us what you got, and it counts here once we&apos;ve checked it. A re-run matches when it lands within 2% of the published score.
      </LabHeader>
      <Suspense fallback={<Loading />}>
        <Scores />
      </Suspense>
    </div>
  );
}
