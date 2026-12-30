import { getSiteContent } from "@/lib/content";
import { formatScore } from "@/lib/format";
import { getHub } from "@/lib/hub";
import { idFromSegments } from "@/lib/itemRoutes";
import { isPreview } from "@/lib/preview";
import { shareCard } from "@/lib/shareCard";

/** A checkpoint's link preview. One that's still in training says so and shows no numbers. */
export async function GET(_: Request, { params }: RouteContext<"/og/model/[...id]">) {
  const id = idFromSegments((await params).id).toLowerCase();
  const [hub, { site }] = await Promise.all([getHub(), getSiteContent()]);
  const model = hub.models.find((m) => m.id.toLowerCase() === id);
  if (!model) return new Response("Not found", { status: 404 });
  const common = { siteName: site.name, title: model.name, subtitle: model.id, text: model.description };
  if (isPreview(model)) return shareCard({ ...common, status: "In training. No measured scores yet." });
  return shareCard({
    ...common,
    scores: (model.benchmarks ?? []).slice(0, 2).map((b) => ({ value: formatScore(b.score, b.unit), label: `${b.name}${b.lowerIsBetter ? ", lower is better" : ""}` })),
    lines: model.training?.curves?.[0]?.series,
  });
}
