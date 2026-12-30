import { api } from "@/lib/api";
import { ensureVisitorId } from "@/lib/lab";
import { labRoute } from "@/lib/labRoute";

/** The next pair this visitor hasn't judged. POST, because the first call sets the visitor cookie. */
export async function POST() {
  const visitor = await ensureVisitorId();
  return labRoute(() => api("/lab/blind/next", { headers: { "X-Visitor": visitor } }));
}
