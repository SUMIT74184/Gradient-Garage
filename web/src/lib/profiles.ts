/**
 * Profile data for `/<username>` and `/people` (server only).
 *
 * Reads the API: GET /users/{username} gives the person and their repos. Fields the API
 * doesn't send yet (bio, followers, achievements…) come out empty, and the page hides what
 * it can't show. The activity calendar is built from real repo dates until the API sends one.
 *
 * Sample data (src/data/profiles.ts, made-up people) is used only when API_URL is unset or
 * PROFILE_SAMPLES=1, and the page says so.
 */
import { cache } from "react";
import { ApiError, API_URL } from "@/lib/api";
import { adminApi, getCurrentUser } from "@/lib/auth";
import { sampleFollowers, sampleFollowing, samplePeople, sampleProfile, sampleRepos, sampleStars } from "@/data/profiles";
import type {
  ContributionDay,
  Contributions,
  PeoplePage,
  PersonSummary,
  RepoKind,
  RepoSummary,
  TimelineMonth,
  UserProfile,
} from "@/lib/profile-types";

export type Loaded<T> = { data: T; sample: boolean };

const SAMPLES = !API_URL || process.env.PROFILE_SAMPLES === "1";

/** The API has no such route yet (FastAPI's default 404), as opposed to "no such user". */
const routeMissing = (e: unknown) => e instanceof ApiError && e.status === 404 && e.body.detail === "Not Found";

const u = encodeURIComponent;

// ---------- what the API sends ----------

type ApiOwner = { username: string; name: string; avatarUrl: string | null };
type ApiRepo = {
  owner: ApiOwner;
  name: string;
  kind: RepoKind;
  description: string;
  visibility: "public" | "private";
  stars: number;
  pushedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  language?: string | null;
  topics?: string[];
  license?: string | null;
  viewer?: { starred: boolean };
};
type ApiRepoPage = { items: ApiRepo[]; total: number };
/** The person; the optional fields arrive as the API grows (see profile-types.ts). */
type ApiUser = ApiOwner & Partial<Omit<UserProfile, "username" | "name" | "avatarUrl">>;
type ApiProfile = { user: ApiUser; isMe: boolean; repos: ApiRepoPage };

const toRepo = (r: ApiRepo): RepoSummary => ({
  owner: r.owner.username,
  name: r.name,
  kind: r.kind,
  description: r.description,
  visibility: r.visibility,
  language: r.language ?? null,
  topics: r.topics ?? [],
  stars: r.stars,
  license: r.license ?? null,
  updatedAt: r.pushedAt ?? r.updatedAt ?? r.createdAt ?? new Date(0).toISOString(),
  isStarred: r.viewer?.starred,
});

// ---------- activity from repo dates, until the API sends real contributions ----------

const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY = 86_400_000;

function activityFromRepos(repos: ApiRepo[], joinedAt: string, year?: number): { contributions: Contributions; timeline: TimelineMonth[] } {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = year ? new Date(Date.UTC(year, 0, 1)) : new Date(today.getTime() - 364 * DAY);
  const to = year ? new Date(Math.min(Date.UTC(year, 11, 31), today.getTime())) : today;
  const counts = new Map<string, number>();
  const bump = (at: string | null) => {
    if (!at) return;
    const d = at.slice(0, 10);
    if (d >= iso(from) && d <= iso(to)) counts.set(d, (counts.get(d) ?? 0) + 1);
  };
  let created = 0;
  let pushes = 0;
  for (const r of repos) {
    bump(r.createdAt);
    if (r.pushedAt && r.pushedAt.slice(0, 10) !== r.createdAt?.slice(0, 10)) {
      bump(r.pushedAt);
      pushes++;
    }
    created++;
  }
  const days: ContributionDay[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) days.push({ date: iso(new Date(t)), count: counts.get(iso(new Date(t))) ?? 0 });
  const total = days.reduce((n, d) => n + d.count, 0);
  const firstYear = new Date(joinedAt).getUTCFullYear() || today.getUTCFullYear();
  const years = Array.from({ length: Math.max(1, today.getUTCFullYear() - firstYear + 1) }, (_, i) => today.getUTCFullYear() - i);
  const sum = created + pushes || 1;

  const inRange = (at: string | null) => !!at && at.slice(0, 10) >= iso(from) && at.slice(0, 10) <= iso(to);
  const byMonth = new Map<string, ApiRepo[]>();
  for (const r of repos) if (inRange(r.createdAt)) byMonth.set(r.createdAt!.slice(0, 7), [...(byMonth.get(r.createdAt!.slice(0, 7)) ?? []), r]);
  const timeline: TimelineMonth[] = [...byMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 6)
    .map(([month, rs]) => ({
      month,
      events: [{ type: "created", repos: rs.map((r) => ({ name: `${r.owner.username}/${r.name}`, kind: r.kind, language: r.language, createdAt: r.createdAt! })) }],
    }));
  if (inRange(joinedAt)) timeline.push({ month: joinedAt.slice(0, 7), events: [{ type: "joined", date: joinedAt }] });

  return {
    contributions: {
      year: year ?? "last",
      total,
      days,
      years,
      breakdown: { commits: Math.round((pushes / sum) * 100), repos: Math.round((created / sum) * 100), stars: 0, reviews: 0 },
    },
    timeline,
  };
}

function toProfile(p: ApiProfile, year?: number): UserProfile {
  const { user } = p;
  const joinedAt = user.joinedAt ?? new Date().toISOString();
  const activity = user.contributions ? null : activityFromRepos(p.repos.items, joinedAt, year);
  return {
    username: user.username,
    name: user.name ?? "",
    avatarUrl: user.avatarUrl,
    bio: user.bio ?? "",
    pronouns: user.pronouns ?? null,
    company: user.company ?? null,
    location: user.location ?? null,
    website: user.website ?? null,
    publicEmail: user.publicEmail ?? null,
    timezone: user.timezone ?? null,
    socials: user.socials ?? [],
    status: user.status ?? null,
    badge: user.badge ?? null,
    joinedAt,
    followers: user.followers ?? 0,
    following: user.following ?? 0,
    // Hide follow counts and the button until the API has follows
    canFollow: typeof user.followers === "number",
    repos: p.repos.total,
    stars: user.stars ?? 0,
    achievements: user.achievements ?? [],
    readme: user.readme ?? null,
    pinned: (user.pinned as unknown as ApiRepo[] | undefined)?.map(toRepo) ?? [],
    contributions: user.contributions ?? activity!.contributions,
    timeline: user.timeline ?? activity!.timeline,
    isFollowing: user.isFollowing,
    isSelf: p.isMe,
  };
}

// ---------- loaders ----------

/** Username of the signed-in visitor, if they picked one. */
export async function viewerUsername(): Promise<string | null> {
  const user = await getCurrentUser().catch(() => null);
  return user?.username ?? null;
}

const fetchProfile = cache(async (username: string, year?: number) =>
  adminApi<ApiProfile>(`/users/${u(username)}?sort=updated${year ? `&year=${year}` : ""}`),
);

/** data is null when there's no such user. */
export async function getProfile(username: string, year?: number): Promise<Loaded<UserProfile | null>> {
  if (SAMPLES) return { data: sampleProfile(username, { viewer: await viewerUsername(), year }), sample: true };
  try {
    return { data: toProfile(await fetchProfile(username, year), year), sample: false };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { data: null, sample: false };
    throw e;
  }
}

export async function getUserRepos(username: string): Promise<Loaded<RepoSummary[]>> {
  if (SAMPLES) return { data: sampleRepos(username), sample: true };
  // First page (30) comes with the profile; the API pages the rest
  return { data: (await fetchProfile(username)).repos.items.map(toRepo), sample: false };
}

export async function getUserStars(username: string, isSelf: boolean): Promise<Loaded<RepoSummary[] | null>> {
  if (SAMPLES) return { data: sampleStars(username), sample: true };
  try {
    return { data: (await adminApi<ApiRepo[]>(`/users/${u(username)}/stars`)).map(toRepo), sample: false };
  } catch (e) {
    if (!routeMissing(e)) throw e;
  }
  // Until other people's stars are public, only your own list is available
  if (isSelf) return { data: (await adminApi<ApiRepo[]>("/auth/me/stars")).map(toRepo), sample: false };
  return { data: null, sample: false };
}

/** null when the API has no follows yet. */
export async function getFollows(username: string, which: "followers" | "following"): Promise<Loaded<PersonSummary[] | null>> {
  if (SAMPLES) {
    const viewer = await viewerUsername();
    return { data: which === "followers" ? sampleFollowers(username, viewer) : sampleFollowing(username, viewer), sample: true };
  }
  try {
    return { data: await adminApi<PersonSummary[]>(`/users/${u(username)}/${which}`), sample: false };
  } catch (e) {
    if (routeMissing(e)) return { data: null, sample: false };
    throw e;
  }
}

const sortPeople = (items: PersonSummary[], sort: string) =>
  items.sort((a, b) =>
    sort === "repos" ? b.repos - a.repos : sort === "name" ? (a.name || a.username).localeCompare(b.name || b.username) : b.followers - a.followers || b.repos - a.repos,
  );

export async function searchPeople(q: string, sort: string): Promise<Loaded<PeoplePage>> {
  if (SAMPLES) {
    const items = sortPeople(samplePeople(q, await viewerUsername()), sort);
    return { data: { items, total: items.length }, sample: true };
  }
  try {
    return { data: await adminApi<PeoplePage>(`/users?q=${u(q)}&sort=${u(sort)}`), sample: false };
  } catch (e) {
    if (!routeMissing(e)) throw e;
  }
  // No people directory on the API yet: list the owners of public repos
  const owners = new Map<string, PersonSummary>();
  for (let page = 1; page <= 3; page++) {
    const res = await adminApi<ApiRepoPage>(`/repos?sort=stars&page_size=100&page=${page}`);
    for (const r of res.items) {
      const o = owners.get(r.owner.username) ?? { ...r.owner, bio: "", followers: 0, repos: 0 };
      o.repos++;
      owners.set(r.owner.username, o);
    }
    if (page * 100 >= res.total) break;
  }
  const needle = q.trim().toLowerCase();
  const items = sortPeople([...owners.values()].filter((p) => !needle || `${p.username} ${p.name}`.toLowerCase().includes(needle)), sort);
  return { data: { items, total: items.length }, sample: false };
}
