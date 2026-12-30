import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { ensureVisitorId } from "@/lib/lab";
import { labJson, labRoute } from "@/lib/labRoute";
import { rateLimiter } from "@/lib/rateLimit";

const limited = rateLimiter(10, 60_000);

export async function POST(request: Request, { params }: RouteContext<"/api/lab/runs/[slug]/guess">) {
  if (limited(request)) return labJson({ error: "That's a lot of guesses; wait a minute." }, 429);
  const { slug } = await params;
  const { value } = (await request.json().catch(() => ({}))) as { value?: unknown };
  if (typeof value !== "number" || !Number.isFinite(value)) return labJson({ error: "Enter a number." }, 400);
  const visitor = await ensureVisitorId();
  const token = await getToken();
  return labRoute(() => api(`/lab/runs/${encodeURIComponent(slug)}/guess`, { method: "POST", token, body: JSON.stringify({ visitor, value }) }));
}
