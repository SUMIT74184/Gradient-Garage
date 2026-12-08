/** `git clone https://site/<owner>/<repo>.git` lands here; the API speaks git's smart HTTP protocol.
 * Credentials (an access token as the Basic-auth password) pass through untouched. */
import { forward } from "@/lib/proxy";

export async function forwardGit(req: Request, owner: string, repo: string, endpoint: string) {
  const headers: Record<string, string> = {};
  for (const h of ["authorization", "content-type", "content-encoding", "accept", "git-protocol"]) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  const name = repo.endsWith(".git") ? repo : `${repo}.git`;
  return forward(`/git/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${endpoint}`, {
    method: req.method,
    headers,
    body: req.method === "POST" ? req.body : null,
    search: new URL(req.url).search,
  });
}
