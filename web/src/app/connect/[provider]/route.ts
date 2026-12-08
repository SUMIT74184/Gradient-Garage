import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@/lib/api";
import { adminApi, getToken, safeNext } from "@/lib/auth";
import { CONNECT_COOKIE, encodeFlow, isConnectProvider } from "@/lib/connect";

/**
 * Starts "Connect GitHub / GitLab" for the signed-in member. The API signs the OAuth state (bound to this
 * member) and keeps the PKCE verifier; we keep the state in a short-lived cookie to tie the callback to
 * this browser, then send the member to the provider.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/connect/[provider]">) {
  const { provider } = await params;
  if (!isConnectProvider(provider)) return new NextResponse("Not found", { status: 404 });
  const sp = request.nextUrl.searchParams;
  const next = safeNext(sp.get("next"), "/new/import");
  const back = (key: string, value: string) => {
    const url = new URL(next, request.nextUrl.origin);
    url.searchParams.set(key, value);
    return NextResponse.redirect(url);
  };
  if (!(await getToken())) {
    const login = new URL("/login", request.nextUrl.origin);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  let url: string;
  try {
    ({ url } = await adminApi<{ url: string }>(`/connections/${provider}/start`, {
      method: "POST",
      body: JSON.stringify({ host: sp.get("host") || null, authorize: sp.get("authorize") === "1" }),
    }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return NextResponse.redirect(new URL("/login", request.nextUrl.origin));
    return back("connectError", e instanceof ApiError ? String(e.body.detail ?? "Couldn't start the connection.") : "Couldn't start the connection.");
  }
  const target = new URL(url);
  const state = target.searchParams.get("state");
  if (target.protocol !== "https:" || !state) return back("connectError", "Couldn't start the connection.");

  (await cookies()).set(CONNECT_COOKIE, encodeFlow({ p: provider, s: state, n: next }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/connect",
    maxAge: 600,
  });
  return NextResponse.redirect(target);
}
