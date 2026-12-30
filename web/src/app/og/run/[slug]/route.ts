import { getSiteContent } from "@/lib/content";
import { getRun } from "@/lib/lab";
import { metricLabel, withUnit } from "@/lib/labFormat";
import { shareCard } from "@/lib/shareCard";

/** A training run's link preview: its curves so far, and the score once there is one. */
export async function GET(_: Request, { params }: RouteContext<"/og/run/[slug]">) {
  const { slug } = await params;
  const [run, { site }] = await Promise.all([getRun(slug).catch(() => null), getSiteContent()]);
  if (!run) return new Response("Not found", { status: 404 });
  const lines = new Map<string, [number, number][]>();
  for (const p of run.points) for (const [k, v] of Object.entries(p.metrics)) if (/loss/i.test(k)) (lines.get(k) ?? lines.set(k, []).get(k)!).push([p.step, v]);
  const first = (k: string) => (/train/i.test(k) ? 0 : 1);
  return shareCard({
    siteName: site.name,
    title: run.title,
    status: run.finalScore === null ? (run.status === "live" ? "Training now" : run.status === "scheduled" ? "Starting soon" : "Ended without a score") : undefined,
    scores: run.finalScore === null ? [] : [{ value: withUnit(run.finalScore, run.metricUnit), label: `${run.metricName}, ${run.lowerIsBetter ? "lower" : "higher"} is better` }],
    lines: [...lines].sort(([a], [b]) => first(a) - first(b) || a.localeCompare(b)).map(([k, points]) => ({ label: metricLabel(k), points })),
  });
}
