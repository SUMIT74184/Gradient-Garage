"use client";

import { useEffect } from "react";

const KEY = "gg_wake";
// Render's free plan sleeps after 15 minutes idle; ping again if this tab has been quiet that long
const EVERY_MS = 10 * 60 * 1000;

/** Wakes the API when someone opens the site (see app/api/wake/route.ts). Renders nothing. */
export function WakeApi() {
  useEffect(() => {
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < EVERY_MS) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      // Storage blocked: ping anyway
    }
    fetch("/api/wake", { method: "POST", keepalive: true }).catch(() => {});
  }, []);
  return null;
}
