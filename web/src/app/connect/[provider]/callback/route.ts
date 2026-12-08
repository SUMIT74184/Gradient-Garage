import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@/lib/api";
import { adminApi, getToken, safeNext } from "@/lib/auth";
import { CONNECT_COOKIE, decodeFlow, isConnectProvider } from "@/lib/connect";

/**
 * The provider sends the member back here. The state must match the one this browser started with; the API
 * checks it again (signature, member, expiry), exchanges the code and stores the token. We never see it.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/connect/[provider]/callback">) {
  const { provider } = await params;
  const jar = await cookies();
  const flow = decodeFlow(jar.get(CONNECT_COOKIE)?.value);
  jar.delete({ name: CONNECT_COOKIE, path: "/connect" });

  const next = safeNext(flow?.n, "/new/import");
  const back = (key: string, value: string) => {
    const url = new URL(next, request.nextUrl.origin);
    url.searchParams.set(key, value);
    return NextResponse.redirect(url);
  };
  const sp = request.nextUrl.searchParams;
  const label = provider === "github" ? "GitHub" : "GitLab";
  if (sp.get("error")) return back("connectError", `The ${label} connection was canceled.`);
  const valid = isConnectProvider(provider) && !!flow && flow.p === provider && !!sp.get("code") && sp.get("state") === flow.s;
  // GitHub's install page can return without a usable code (the app was already installed, repositories were
  // changed from GitHub's settings, or no state came back). Finish with a plain authorize: GitHub skips the
  // prompt for an app the member already approved, so this is one more redirect, not another screen.
  if (!valid && provider === "github" && (sp.get("installation_id") || sp.get("setup_action"))) {
    const again = new URL("/connect/github", request.nextUrl.origin);
    again.searchParams.set("authorize", "1");
    again.searchParams.set("next", next);
    return NextResponse.redirect(again);
  }
  if (!valid) {
    return back("connectError", "That connection link expired or was opened in another browser. Please try again.");
  }
  if (!(await getToken())) return NextResponse.redirect(new URL("/login", request.nextUrl.origin));

  try {
    await adminApi(`/connections/${provider}/finish`, {
      method: "POST",
      body: JSON.stringify({ code: sp.get("code"), state: flow.s }),
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return NextResponse.redirect(new URL("/login", request.nextUrl.origin));
    // API messages are written for members and carry no secrets
    return back("connectError", e instanceof ApiError ? String(e.body.detail ?? `Couldn't connect ${label}.`) : `Couldn't connect ${label}.`);
  }
  return back("connected", provider);
}
