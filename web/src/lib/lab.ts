/** Server-side reads for the Lab pages. Every one needs the API; without it the pages say so. */
import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { api, API_URL, ApiError } from "@/lib/api";
import type { BlindResult, Findings, RerunSummary, Reruns, RunDetail, RunSummary } from "@/lib/lab-types";

/** Cache tag for the site-wide re-run counts; the admin panel expires it after a review. */
export const RERUNS_TAG = "reruns";

const VISITOR = "gg_visitor";

/** The random id that lets one visitor vote and guess once. The API only stores its hash. */
export async function visitorId(): Promise<string | undefined> {
  return (await cookies()).get(VISITOR)?.value;
}

/** Same, creating it when missing. Only call from a Route Handler. */
export async function ensureVisitorId(): Promise<string> {
  const jar = await cookies();
  const have = jar.get(VISITOR)?.value;
  if (have && have.length >= 16 && have.length <= 100) return have;
  const id = crypto.randomUUID();
  jar.set(VISITOR, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return id;
}

export const getRuns = () => api<RunSummary[]>("/lab/runs");

/** One run with its points, or null when there's no such run. */
export async function getRun(slug: string, after?: number): Promise<RunDetail | null> {
  const visitor = await visitorId();
  try {
    return await api<RunDetail>(`/lab/runs/${encodeURIComponent(slug)}${after === undefined ? "" : `?after=${after}`}`, {
      headers: visitor ? { "X-Visitor": visitor } : undefined,
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const getFindings = (q: { q?: string; model?: string; result?: string }) =>
  api<Findings>(`/lab/findings?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`);

export const getBlindResults = () => api<BlindResult[]>("/lab/blind/results");

async function cachedReruns(model: string): Promise<Reruns> {
  "use cache";
  cacheLife("minutes");
  cacheTag(RERUNS_TAG);
  return api<Reruns>(`/lab/reproductions?model=${encodeURIComponent(model)}`);
}

/** Re-runs of one checkpoint's scores. The page still works when this can't be read. */
export async function getReruns(model: string): Promise<Reruns | null> {
  if (!API_URL) return null;
  return cachedReruns(model).catch(() => null);
}

/** Site-wide re-run counts plus the latest accepted re-runs, read fresh. */
export async function getAllReruns(): Promise<Reruns | null> {
  if (!API_URL) return null;
  return api<Reruns>("/lab/reproductions").catch(() => null);
}

async function cachedRerunSummary(): Promise<RerunSummary> {
  "use cache";
  cacheLife("minutes");
  cacheTag(RERUNS_TAG);
  // Throws on failure, so an error is never cached
  return (await api<Reruns>("/lab/reproductions")).summary;
}

export async function getRerunSummary(): Promise<RerunSummary> {
  if (!API_URL) return {};
  return cachedRerunSummary().catch(() => ({}));
}
