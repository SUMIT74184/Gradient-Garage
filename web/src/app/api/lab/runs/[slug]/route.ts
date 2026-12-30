import { getRun } from "@/lib/lab";
import { labJson, labRoute } from "@/lib/labRoute";

/** Polled by the live page: the run's state and every point after `?after=<id>`. */
export async function GET(request: Request, { params }: RouteContext<"/api/lab/runs/[slug]">) {
  const { slug } = await params;
  const after = Number(new URL(request.url).searchParams.get("after"));
  if (!Number.isInteger(after) || after < 0) return labJson({ error: "after must be a point id" }, 400);
  return labRoute(async () => (await getRun(slug, after)) ?? { gone: true });
}
