/** Streaming pass-through to the API for files, archives, uploads and git traffic. */
import { API_URL } from "@/lib/api";

const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET ?? "";

/** Response headers worth passing back to the browser / git client. */
const PASS_BACK = ["content-type", "content-length", "content-disposition", "content-security-policy", "x-content-type-options", "cache-control", "www-authenticate", "expires", "pragma"];

export async function forward(
  path: string,
  init: { method?: string; token?: string; headers?: Record<string, string>; body?: ReadableStream<Uint8Array> | null; search?: string } = {},
): Promise<Response> {
  if (!API_URL) return new Response("API_URL is not set\n", { status: 503 });
  const headers: Record<string, string> = { ...init.headers };
  if (INTERNAL_SECRET) headers["X-Internal-Secret"] = INTERNAL_SECRET;
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}${path}${init.search ?? ""}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body ?? undefined,
      cache: "no-store",
      redirect: "manual",
      // Required by Node's fetch to stream a request body
      ...(init.body ? { duplex: "half" } : {}),
    } as RequestInit);
  } catch {
    return new Response("Can't reach the API\n", { status: 502 });
  }
  const out = new Headers();
  for (const h of PASS_BACK) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

/** Same-origin check for cookie-authenticated POSTs from the browser. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin navigations and non-browser clients
  try {
    const o = new URL(origin);
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return o.host === host;
  } catch {
    return false;
  }
}
