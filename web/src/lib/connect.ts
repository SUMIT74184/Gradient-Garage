/** "Connect GitHub / GitLab" (read-only, for imports). Separate from sign-in: its own cookie, path /connect. */
export const CONNECT_COOKIE = "gg_connect";

export type ConnectFlow = { p: string; s: string; n: string };

export const isConnectProvider = (p: string): p is "github" | "gitlab" => p === "github" || p === "gitlab";

export function encodeFlow(flow: ConnectFlow) {
  return Buffer.from(JSON.stringify(flow)).toString("base64url");
}

export function decodeFlow(raw: string | undefined): ConnectFlow | null {
  if (!raw) return null;
  try {
    const f = JSON.parse(Buffer.from(raw, "base64url").toString()) as ConnectFlow;
    return typeof f.p === "string" && typeof f.s === "string" && typeof f.n === "string" ? f : null;
  } catch {
    return null;
  }
}
