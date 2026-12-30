import { api } from "@/lib/api";
import { ensureVisitorId } from "@/lib/lab";
import { labJson, labRoute } from "@/lib/labRoute";
import { rateLimiter } from "@/lib/rateLimit";

const limited = rateLimiter(40, 60_000);

export async function POST(request: Request, { params }: RouteContext<"/api/lab/blind/[id]">) {
  if (limited(request)) return labJson({ error: "That's a lot of votes; wait a minute." }, 429);
  const { id } = await params;
  const { choice } = (await request.json().catch(() => ({}))) as { choice?: unknown };
  const visitor = await ensureVisitorId();
  return labRoute(() => api(`/lab/blind/${encodeURIComponent(id)}/vote`, { method: "POST", body: JSON.stringify({ visitor, choice }) }));
}
