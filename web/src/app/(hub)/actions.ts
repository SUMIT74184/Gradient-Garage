"use server";

/** Repository mutations, each as the signed-in user; the API checks who may do what. */
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { adminApi, type AdminUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/admin/types";
import { HUB_TAG } from "@/lib/hub";
import type { AccessToken, ImportJob, ImportPreview, ProviderAccount, ProviderRepoPage, Repo, RepoKind, Visibility } from "@/lib/repos-shared";
import { repoUrl } from "@/lib/repos-shared";

function failure(e: unknown): { ok: false; error: string; status?: number; fieldErrors?: Record<string, string> } {
  if (!(e instanceof ApiError)) throw e;
  const issues = (Array.isArray(e.body.errors) ? e.body.errors : Array.isArray(e.body.detail) ? e.body.detail : []) as {
    loc?: (string | number)[];
    msg?: string;
  }[];
  const fields: Record<string, string> = {};
  for (const i of issues) {
    const key = String((i.loc ?? []).filter((p) => p !== "body").at(-1) ?? "_");
    fields[key] ??= (i.msg ?? "Invalid").replace(/^Value error, /, "");
  }
  const message = typeof e.body.detail === "string" ? e.body.detail : "Please check the form.";
  return { ok: false, status: e.status, error: message.charAt(0).toUpperCase() + message.slice(1), fieldErrors: issues.length ? fields : undefined };
}

async function run<T>(fn: () => Promise<T>, { reload = true } = {}): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    if (reload) refresh();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    return failure(e);
  }
}

const enc = (owner: string, name: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

export async function setUsername(username: string) {
  return run(() => adminApi<AdminUser>("/auth/me/username", { method: "PUT", body: JSON.stringify({ username }) }));
}

export async function createRepo(input: { name: string; kind: RepoKind; description: string; visibility: Visibility; readme: boolean }) {
  let repo: Repo;
  try {
    repo = await adminApi<Repo>("/repos", { method: "POST", body: JSON.stringify(input) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?next=/new");
    return failure(e);
  }
  redirect(repoUrl(repo.fullName));
}

// ---------- imports (GitHub / GitLab / Hugging Face) ----------

type Access = { token?: string; useConnection?: boolean };

export async function previewImport(url: string, access: Access = {}) {
  return run(() => adminApi<ImportPreview>("/imports/preview", { method: "POST", body: JSON.stringify({ url, ...access }) }), { reload: false });
}

export async function startImport(
  input: {
    url: string;
    name: string;
    kind: RepoKind;
    description: string;
    visibility: Visibility;
    confirmRights: boolean;
  } & Access,
) {
  let job: ImportJob;
  try {
    job = await adminApi<ImportJob>("/imports", { method: "POST", body: JSON.stringify(input) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?next=/new/import");
    return failure(e);
  }
  redirect(`/new/import/${job.id}`);
}

export async function getImport(id: string) {
  return run(() => adminApi<ImportJob>(`/imports/${encodeURIComponent(id)}`, { cache: "no-store" }), { reload: false });
}

/** The member's repositories at a connected GitHub / GitLab account */
export async function listProviderRepos(provider: ProviderAccount["provider"], host: string, q: string, page: number) {
  const params = new URLSearchParams({ host, q, page: String(page) });
  return run(() => adminApi<ProviderRepoPage>(`/connections/${provider}/repos?${params}`, { cache: "no-store" }), { reload: false });
}

/** Removes the connection here and revokes our access at the provider */
export async function disconnectAccount(provider: ProviderAccount["provider"], host: string) {
  return run(() => adminApi<null>(`/connections/${provider}?${new URLSearchParams({ host })}`, { method: "DELETE" }));
}

export async function cancelImport(id: string) {
  return run(() => adminApi<ImportJob>(`/imports/${encodeURIComponent(id)}/cancel`, { method: "POST" }), { reload: false });
}

export async function updateRepo(
  owner: string,
  name: string,
  patch: { name?: string; kind?: RepoKind; description?: string; visibility?: Visibility; defaultBranch?: string },
) {
  const res = await run(() => adminApi<Repo>(enc(owner, name), { method: "PATCH", body: JSON.stringify(patch) }), { reload: false });
  if (res.ok) {
    updateTag(HUB_TAG); // a linked catalog item may show/hide its "Browse files" link
    if (res.data.name !== name) redirect(`${repoUrl(res.data.fullName)}/settings?saved=1`);
    refresh();
  }
  return res;
}

export async function deleteRepo(owner: string, name: string) {
  const res = await run(() => adminApi<null>(enc(owner, name), { method: "DELETE" }), { reload: false });
  if (!res.ok) return res;
  updateTag(HUB_TAG);
  redirect(`/${owner}?deleted=${encodeURIComponent(name)}`);
}

export async function setStar(owner: string, name: string, starred: boolean) {
  return run(() => adminApi<{ starred: boolean; stars: number }>(`${enc(owner, name)}/star`, { method: "PUT", body: JSON.stringify({ starred }) }), {
    reload: false,
  });
}

/** Create, edit (optionally renaming) or delete one file as a commit; then go to the result. */
export async function saveFile(
  owner: string,
  name: string,
  op: { action: "create" | "update" | "delete"; path: string; previousPath?: string; content?: string; branch: string; message: string; expectedHead?: string },
) {
  let out: { commit: string; branch: string; path: string };
  try {
    out = await adminApi(`${enc(owner, name)}/files`, { method: "POST", body: JSON.stringify(op) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    return failure(e);
  }
  const full = `${owner}/${name}`;
  if (op.action === "delete") {
    const parent = op.path.split("/").slice(0, -1).join("/");
    redirect(parent ? repoUrl(full, "tree", out.branch, parent) : repoUrl(full, "tree", out.branch));
  }
  redirect(repoUrl(full, "blob", out.branch, out.path));
}

export async function listTokens() {
  return run(() => adminApi<AccessToken[]>("/auth/me/tokens"), { reload: false });
}

export async function createToken(input: { name: string; scope: "read" | "write"; expiresInDays: number | null }) {
  return run(() => adminApi<AccessToken & { token: string }>("/auth/me/tokens", { method: "POST", body: JSON.stringify(input) }), { reload: false });
}

export async function revokeToken(id: string) {
  return run(() => adminApi<null>(`/auth/me/tokens/${encodeURIComponent(id)}`, { method: "DELETE" }), { reload: false });
}

/** Team: point a catalog item at a hosted repo (or clear it with null). */
export async function linkRepo(itemId: string, repo: string | null) {
  const res = await run(() =>
    adminApi<{ hostedRepo: string | null }>(`/admin/content/${encodeURIComponent(itemId)}/repo`, { method: "PUT", body: JSON.stringify({ repo }) }),
  );
  if (res.ok) updateTag(HUB_TAG);
  return res;
}
