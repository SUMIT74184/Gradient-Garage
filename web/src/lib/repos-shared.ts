/** Hosted repositories: types, URL helpers and formatting. Safe for client components. */

export type RepoKind = "model" | "dataset" | "code";
export type Visibility = "public" | "private";

export type RepoOwner = { username: string; name: string; avatarUrl: string | null };

export type Repo = {
  id: string;
  owner: RepoOwner;
  name: string;
  fullName: string;
  kind: RepoKind;
  description: string;
  visibility: Visibility;
  defaultBranch: string;
  sizeBytes: number;
  stars: number;
  pushedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  catalog: { type: string; id: string; name: string } | null;
  /** Set when the repo was imported from GitHub / GitLab / Hugging Face */
  source?: { url: string; importedAt: string | null } | null;
  viewer?: { canWrite: boolean; canDelete: boolean; starred: boolean };
};

/** What the import page learns about a source before copying anything */
export type ImportPreview = {
  provider: string;
  providerLabel: string;
  sourceUrl: string;
  sourceName: string;
  name: string;
  kind: RepoKind;
  description: string;
  private: boolean;
  sizeBytes: number | null;
  defaultBranch: string | null;
  branches: number;
  tags: number;
  empty: boolean;
  maxMb: number;
  /** How the source was read: a pasted token, the member's connected account, or anonymously */
  auth: ImportAuth;
};

export type ImportAuth = "token" | "connection" | null;

export type ImportStatus = "queued" | "running" | "done" | "failed" | "canceled";

export type ImportJob = {
  id: string;
  status: ImportStatus;
  phase: "" | "preflight" | "fetching" | "checking" | "finishing";
  provider: string;
  providerLabel: string;
  sourceUrl: string;
  sourceName: string;
  name: string;
  kind: RepoKind;
  visibility: Visibility;
  auth: ImportAuth;
  bytesReceived: number;
  maxBytes: number;
  error: string | null;
  warnings: string[];
  repo: { fullName: string } | null;
  createdAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

/** A GitHub / GitLab account the member connected (read-only) to import from */
export type ProviderAccount = {
  provider: "github" | "gitlab";
  host: string;
  label: string;
  /** false until the site owner registers the GitHub App / GitLab application (the Connect button is then disabled) */
  configured: boolean;
  /** what the owner enters as the callback URL when registering the app */
  callbackUrl: string;
  /** GitHub: where the member chooses which repositories the app may read */
  manageUrl: string | null;
  connection: { login: string; connectedAt: string | null; lastUsedAt: string | null; scopes: string } | null;
};

export type Connections = { enabled: boolean; privateTokens: boolean; providers: ProviderAccount[] };

export type ProviderRepo = {
  fullName: string;
  url: string;
  private: boolean;
  description: string;
  sizeBytes: number | null;
  updatedAt: string | null;
};

export type ProviderRepoPage = { items: ProviderRepo[]; hasMore: boolean; page: number; account: string; manageUrl: string | null };

/** "github.com/owner/repo" or "owner/repo" → normalized host, the way the API compares it */
export function sourceHost(url: string): string | null {
  try {
    const host = new URL(url.includes("://") ? url : `https://${url}`).hostname.toLowerCase().replace(/\.$/, "");
    return ({ "www.github.com": "github.com", "www.gitlab.com": "gitlab.com", "hf.co": "huggingface.co" } as Record<string, string>)[host] ?? host;
  } catch {
    return null;
  }
}

export type RepoDetail = Repo & { empty: boolean; branches: string[]; tags: string[]; limits: { maxFileMb: number } };

export type CommitBrief = { sha: string; shortSha: string; subject: string; authorName: string; committedAt: string };

export type Location = { ref: string; refKind: "branch" | "tag" | "commit"; sha: string; path: string };

export type TreeEntry = { name: string; path: string; type: "dir" | "file" | "submodule" | "symlink"; size: number | null; lastCommit: CommitBrief | null };

export type Tree = Location & {
  type: "dir" | "file";
  lastCommit?: CommitBrief | null;
  commitCount?: number;
  entries?: TreeEntry[];
  readme?: { path: string; name: string; text: string; truncated: boolean } | null;
};

export type Blob = Location & {
  type: "file" | "dir";
  name?: string;
  size?: number;
  binary?: boolean;
  truncated?: boolean;
  text?: string | null;
  lastCommit?: CommitBrief | null;
};

export type Commit = {
  sha: string;
  shortSha: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authoredAt: string;
  committerName: string;
  committedAt: string;
  subject: string;
  body: string;
};

export type DiffFile = {
  path: string;
  oldPath: string | null;
  status: "added" | "deleted" | "modified" | "renamed";
  binary: boolean;
  patch: string | null;
  tooLarge: boolean;
  additions: number;
  deletions: number;
};

export type CommitDetail = Commit & { diff: { files: DiffFile[]; additions: number; deletions: number; truncated: boolean } };

export type CommitPage = Location & { page: number; hasMore: boolean; commits: Commit[] };

export type RepoList = { items: Repo[]; total: number; page: number; pageSize: number };

export type Profile = { user: RepoOwner & { joinedAt: string | null }; isMe: boolean; repos: RepoList };

export type AccessToken = { id: string; name: string; prefix: string; scope: "read" | "write"; createdAt: string; lastUsedAt: string | null; expiresAt: string | null };

export const KIND_LABEL: Record<RepoKind, string> = { model: "Model", dataset: "Dataset", code: "Code" };

// ---------- URLs ----------

/** Encode each path segment, keeping the slashes. */
export const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

export function repoUrl(fullName: string, view?: "tree" | "blob" | "commits" | "raw" | "upload" | "new" | "edit", ref?: string, path?: string) {
  const base = `/${fullName}`;
  if (!view) return base;
  const parts = [ref, path].filter(Boolean).map((s) => encPath(s!));
  return [base, view, ...parts].join("/");
}

/** Joined catch-all segments → the `spec` the API resolves (`<ref>/<path>`). */
export const specOf = (segments: string[] | undefined) => (segments ?? []).map((s) => decodeURIComponent(s)).join("/");

// ---------- display ----------

export function formatBytes(n: number | null | undefined) {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "";
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [30, "day"],
    [12, "month"],
    [Infinity, "year"],
  ];
  let v = s;
  for (const [size, unit] of steps) {
    if (Math.abs(v) < size) return rtf.format(Math.round(v), unit);
    v /= size;
  }
  return "";
}
