import { getToken } from "@/lib/auth";
import { forward, sameOrigin } from "@/lib/proxy";

/** Browser uploads: streamed straight to the API as the signed-in user (no size cap here; the API checks). */
export async function POST(req: Request, ctx: RouteContext<"/api/repos/[owner]/[repo]/upload">) {
  if (!sameOrigin(req)) return Response.json({ detail: "cross-site request refused" }, { status: 403 });
  const { owner, repo } = await ctx.params;
  const token = await getToken();
  if (!token) return Response.json({ detail: "sign in required" }, { status: 401 });
  return forward(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/upload`, {
    method: "POST",
    token,
    headers: { "Content-Type": req.headers.get("content-type") ?? "" },
    body: req.body,
  });
}
