import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { labJson, labRoute } from "@/lib/labRoute";
import { rateLimiter } from "@/lib/rateLimit";

const limited = rateLimiter(10, 60_000);

/** A signed-in member's re-run of a published score. It shows up once the team has reviewed it. */
export async function POST(request: Request) {
  if (limited(request)) return labJson({ error: "Too many submissions; wait a minute." }, 429);
  const token = await getToken();
  if (!token) return labJson({ error: "Sign in to submit a re-run." }, 401);
  const body = await request.text();
  return labRoute(() => api("/lab/reproductions", { method: "POST", token, body }));
}
