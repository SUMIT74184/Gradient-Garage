"use server";

/** Follow, star and profile edits. They return a result instead of refreshing the page; the UI updates itself. */
import { refresh } from "next/cache";
import { ApiError } from "@/lib/api";
import { adminApi } from "@/lib/auth";
import type { ProfileEdit } from "@/lib/profile-types";

const MISSING = "This isn't available on the server yet.";

export type QuietResult = { ok: true } | { ok: false; error: string };

async function run(fn: () => Promise<unknown>): Promise<QuietResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.status === 401) return { ok: false, error: "signed-out" };
    if (e.status === 404 && e.body.detail === "Not Found") return { ok: false, error: MISSING };
    return { ok: false, error: e.message };
  }
}

const u = encodeURIComponent;

export async function setFollow(username: string, follow: boolean) {
  return run(() => adminApi(`/users/${u(username)}/follow`, { method: follow ? "PUT" : "DELETE" }));
}

export async function setStar(owner: string, name: string, star: boolean) {
  return run(() => adminApi(`/repos/${u(owner)}/${u(name)}/star`, { method: "PUT", body: JSON.stringify({ starred: star }) }));
}

export async function saveProfile(edit: ProfileEdit): Promise<QuietResult & { partial?: boolean }> {
  let res = await run(() => adminApi("/auth/me/profile", { method: "PATCH", body: JSON.stringify(edit) }));
  let partial = false;
  if (!res.ok && res.error === MISSING) {
    // No profile fields on the API yet: the display name is the one thing it can store
    res = await run(() => adminApi("/auth/me", { method: "PATCH", body: JSON.stringify({ name: edit.name }) }));
    partial = res.ok;
  }
  if (res.ok) refresh();
  return { ...res, partial };
}

export async function chooseUsername(username: string) {
  const res = await run(() => adminApi("/auth/me/username", { method: "PUT", body: JSON.stringify({ username }) }));
  if (res.ok) refresh();
  return res;
}
