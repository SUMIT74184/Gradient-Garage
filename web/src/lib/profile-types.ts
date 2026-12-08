/**
 * Public profiles (`/<username>`), GitHub-style. Client-safe types only.
 *
 * API contract the web expects (`/api/v1`), see docs/repos-plan.md §4:
 *   GET    /users?q=&sort=&page=                 → PeoplePage
 *   GET    /users/{username}                     → { user, isMe, repos } (built: user is username/name/
 *                                                  avatarUrl/joinedAt today; the other UserProfile fields
 *                                                  are read when the API adds them)
 *   GET    /users/{username}/contributions?year= → Contributions
 *   GET    /users/{username}/stars               → RepoSummary[]
 *   GET    /users/{username}/followers|following → PersonSummary[]
 *   PUT|DELETE /users/{username}/follow
 *   PATCH  /auth/me/profile                      → ProfileEdit fields
 *   PUT    /repos/{owner}/{name}/star  { starred }   (built)
 *   PUT    /auth/me/username           { username }  (built)
 */

export type RepoKind = "model" | "dataset" | "code";

export type RepoSummary = {
  owner: string;
  name: string;
  kind: RepoKind;
  description: string;
  visibility: "public" | "private";
  /** Main language, when the repo has code */
  language?: string | null;
  topics: string[];
  stars: number;
  license?: string | null;
  updatedAt: string;
  /** Whether the viewer starred it */
  isStarred?: boolean;
};

export type SocialLink = { kind: "github" | "x" | "linkedin" | "huggingface" | "mastodon" | "other"; url: string };

export type Achievement = { id: string; name: string; emoji: string; description: string; tier?: 2 | 3 | 4 };

export type ContributionDay = { date: string; count: number };

export type Contributions = {
  year: number | "last";
  total: number;
  /** One entry per day, oldest first, covering the year (or the last 365 days) */
  days: ContributionDay[];
  /** Years with activity, newest first, for the year switcher */
  years: number[];
  /** Share of the year's activity, 0–100 each */
  breakdown: { commits: number; repos: number; stars: number; reviews: number };
};

export type TimelineEvent =
  | { type: "commits"; total: number; repos: { name: string; count: number }[] }
  | { type: "created"; repos: { name: string; kind: RepoKind; language?: string | null; createdAt: string }[] }
  | { type: "starred"; repos: { fullName: string }[] }
  | { type: "joined"; date: string };

export type TimelineMonth = { month: string; events: TimelineEvent[] };

export type PersonSummary = {
  username: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  location?: string | null;
  company?: string | null;
  followers: number;
  repos: number;
  isFollowing?: boolean;
};

export type UserProfile = PersonSummary & {
  pronouns?: string | null;
  website?: string | null;
  publicEmail?: string | null;
  /** IANA zone, e.g. "Asia/Kolkata", for the "local time" line */
  timezone?: string | null;
  socials: SocialLink[];
  status?: { emoji: string; text: string; busy?: boolean } | null;
  /** "team" members of the site get a badge */
  badge?: "team" | null;
  joinedAt: string;
  following: number;
  stars: number;
  achievements: Achievement[];
  /** Markdown, shown above the pinned repos (GitHub's profile README) */
  readme?: string | null;
  pinned: RepoSummary[];
  contributions: Contributions;
  timeline: TimelineMonth[];
  isSelf?: boolean;
  /** False until the API supports follows: the page hides follower counts and the button */
  canFollow?: boolean;
};

export type ProfileEdit = Pick<
  UserProfile,
  "avatarUrl" | "name" | "bio" | "pronouns" | "company" | "location" | "website" | "publicEmail" | "timezone" | "socials" | "readme"
> & { status?: UserProfile["status"] };

export type PeoplePage = { items: PersonSummary[]; total: number };

export const PROFILE_TABS = ["overview", "repositories", "stars", "followers", "following"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** Same rule as the API: lowercase a–z, 0–9 and single hyphens, 1–39 chars. */
export const USERNAME_RE = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/;
