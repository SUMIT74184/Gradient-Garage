import { after } from "next/server";
import { API_URL } from "@/lib/api";

// Waking an API on Render's free plan takes up to about a minute
export const maxDuration = 60;

// Per server instance: one wake call at a time is enough, however many visitors arrive
let lastPing = 0;

/**
 * Sent by the browser as soon as a page loads (components/WakeApi.tsx). Answers at once, then pings
 * the API in the background, so a sleeping API starts booting while the visitor reads the
 * prerendered page instead of when they first click something that needs it. POST, so it is
 * never prerendered or cached.
 */
export async function POST() {
  if (API_URL && Date.now() - lastPing > 30_000) {
    lastPing = Date.now();
    after(async () => {
      await fetch(`${API_URL}/health`, { cache: "no-store", signal: AbortSignal.timeout(55_000) }).catch(() => {});
    });
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
