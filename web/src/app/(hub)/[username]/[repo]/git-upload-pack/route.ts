import { forwardGit } from "@/lib/git-proxy";

export async function POST(req: Request, ctx: RouteContext<"/[username]/[repo]/git-upload-pack">) {
  const { username: owner, repo } = await ctx.params;
  return forwardGit(req, owner, repo, "git-upload-pack");
}
