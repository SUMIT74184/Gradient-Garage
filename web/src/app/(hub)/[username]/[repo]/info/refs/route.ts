import { forwardGit } from "@/lib/git-proxy";

export async function GET(req: Request, ctx: RouteContext<"/[username]/[repo]/info/refs">) {
  const { username: owner, repo } = await ctx.params;
  return forwardGit(req, owner, repo, "info/refs");
}
