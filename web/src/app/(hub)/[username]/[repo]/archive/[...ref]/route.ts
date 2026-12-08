import { getToken } from "@/lib/auth";
import { forward } from "@/lib/proxy";
import { specOf } from "@/lib/repos";

/** Download a branch, tag or commit as a ZIP. */
export async function GET(_: Request, ctx: RouteContext<"/[username]/[repo]/archive/[...ref]">) {
  const { username: owner, repo, ref } = await ctx.params;
  const search = `?${new URLSearchParams({ ref: specOf(ref).replace(/\.zip$/, "") })}`;
  return forward(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/archive`, { token: await getToken(), search });
}
