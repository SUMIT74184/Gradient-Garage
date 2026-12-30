/** Hosted git repositories: server-side data loading (plus everything in repos-shared). */
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ApiError } from "@/lib/api";
import { adminApi } from "@/lib/auth";
import type { CommitDetail, CommitPage, Profile, RepoDetail, RepoList, Tree, Blob } from "@/lib/repos-shared";

export * from "@/lib/repos-shared";

/** This site's origin as the visitor sees it (for clone URLs). */
export async function siteOrigin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Base of clone/push URLs. GIT_URL points git straight at the API (e.g. https://git.example.com)
 * when this site runs on a host with a small request-body limit, such as Vercel (4.5 MB). */
export async function gitOrigin() {
  return process.env.GIT_URL ? process.env.GIT_URL.replace(/\/$/, "") : siteOrigin();
}

// ---------- data ----------

async function load<T>(path: string): Promise<T> {
  try {
    return await adminApi<T>(path);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
}

const q = (params: Record<string, string | number | undefined>) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
};

const base = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo.replace(/\.git$/, ""))}`;

export const getRepo = cache((owner: string, repo: string) => load<RepoDetail>(base(owner, repo)));

/** Tree for `spec`, or null when the repo has no commits yet. */
export async function getTree(owner: string, repo: string, spec: string): Promise<Tree | null> {
  try {
    return await adminApi<Tree>(`${base(owner, repo)}/tree${q({ spec })}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404 && e.body.empty) return null;
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
}

export const getBlob = (owner: string, repo: string, spec: string) => load<Blob>(`${base(owner, repo)}/blob${q({ spec })}`);
export const getCommits = (owner: string, repo: string, spec: string, page = 1) => load<CommitPage>(`${base(owner, repo)}/commits${q({ spec, page })}`);
export const getCommit = (owner: string, repo: string, sha: string) => load<CommitDetail>(`${base(owner, repo)}/commit/${encodeURIComponent(sha)}`);
export const getProfile = (username: string, params: { q?: string; kind?: string; sort?: string; page?: number } = {}) =>
  load<Profile>(`/users/${encodeURIComponent(username)}${q(params)}`);
export const explore = (params: { q?: string; kind?: string; sort?: string; page?: number }) => load<RepoList>(`/repos${q(params)}`);

