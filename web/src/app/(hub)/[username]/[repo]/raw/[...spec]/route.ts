import { getToken } from "@/lib/auth";
import { forward } from "@/lib/proxy";
import { specOf } from "@/lib/repos";

/** Raw file bytes (images in READMEs, "Raw" and "Download" buttons). The API sets safe content types. */
export async function GET(req: Request, ctx: RouteContext<"/[username]/[repo]/raw/[...spec]">) {
  const { username: owner, repo, spec } = await ctx.params;
  const download = new URL(req.url).searchParams.get("download") === "1";
  const search = `?${new URLSearchParams({ spec: specOf(spec), ...(download ? { download: "true" } : {}) })}`;
  return forward(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/raw`, { token: await getToken(), search });
}
