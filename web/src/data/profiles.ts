/**
 * Sample profiles, used while the API has no /users endpoints yet (or when API_URL is unset).
 * Everyone here is made up. Contribution numbers are generated from a seed per username.
 */
import type {
  Achievement,
  ContributionDay,
  Contributions,
  PersonSummary,
  RepoSummary,
  TimelineMonth,
  UserProfile,
} from "@/lib/profile-types";

type Seed = Omit<UserProfile, "contributions" | "timeline" | "pinned" | "followers" | "following" | "repos" | "stars"> & {
  repos: Omit<RepoSummary, "owner" | "updatedAt" | "visibility">[];
  pinned: string[];
  followsList: string[];
  starredList: string[];
  /** Average commits on an active day, and how often a day is active (0–1) */
  pace: [number, number];
};

const A: Record<string, Achievement> = {
  pull: { id: "pull-shark", name: "Pull Shark", emoji: "🦈", description: "Merged pull requests", tier: 2 },
  quick: { id: "quickdraw", name: "Quickdraw", emoji: "⚡", description: "Closed an issue within 5 minutes of opening" },
  yolo: { id: "yolo", name: "YOLO", emoji: "🎲", description: "Pushed straight to main without a review" },
  star: { id: "starstruck", name: "Starstruck", emoji: "⭐", description: "Created a repository with 16+ stars", tier: 3 },
  pair: { id: "pair", name: "Pair Extraordinaire", emoji: "👯", description: "Co-authored commits" },
  early: { id: "early", name: "Early Bird", emoji: "🐣", description: "One of the first 100 members" },
  data: { id: "data", name: "Data Hoarder", emoji: "🗄️", description: "Published 3+ datasets" },
  ship: { id: "ship", name: "Shipper", emoji: "🚀", description: "Pushed on 30 days in a row", tier: 2 },
};

const SEEDS: Seed[] = [
  {
    username: "mira-chen",
    name: "Mira Chen",
    avatarUrl: null,
    pronouns: "she/her",
    bio: "Training small language models that run on a laptop. Distillation, quantization, eval harnesses.",
    company: "@tinylab",
    location: "Toronto, Canada",
    timezone: "America/Toronto",
    website: "https://example.com/mira",
    publicEmail: null,
    socials: [
      { kind: "x", url: "https://x.com/example" },
      { kind: "huggingface", url: "https://huggingface.co/example" },
    ],
    status: { emoji: "🧪", text: "Running ablations all week" },
    badge: "team",
    joinedAt: "2025-02-14T00:00:00Z",
    achievements: [A.early, A.star, A.pull, A.ship, A.quick],
    readme: `### Hi, I'm Mira 👋

I make **small models do big-model things**. Most of what I publish here is:

- 🧠 distilled checkpoints under 1B parameters
- 📏 an eval harness that runs in under 10 minutes
- 🗜️ notes on 4-bit quantization that actually holds up

Currently working on \`tiny-reasoner\`, a 350M model that shows its work.

Reach me through the discussions on any of my repos.`,
    repos: [
      { name: "tiny-reasoner", kind: "model", description: "350M model distilled for step-by-step reasoning.", language: "Python", topics: ["distillation", "reasoning", "small-models"], stars: 412, license: "Apache-2.0" },
      { name: "quick-evals", kind: "code", description: "An eval harness that finishes before your coffee does.", language: "Python", topics: ["evaluation", "benchmarks"], stars: 236, license: "MIT" },
      { name: "q4-notes", kind: "code", description: "Experiments and write-ups on 4-bit quantization.", language: "Jupyter Notebook", topics: ["quantization"], stars: 88, license: "CC-BY-4.0" },
      { name: "gsm-hard-mini", kind: "dataset", description: "A harder, smaller GSM8K-style math set.", language: null, topics: ["math", "eval"], stars: 57, license: "CC-BY-4.0" },
      { name: "rope-scaling-lab", kind: "code", description: "Playing with long-context RoPE scaling tricks.", language: "Python", topics: ["long-context"], stars: 19, license: "MIT" },
      { name: "dotfiles", kind: "code", description: "My shell and editor setup.", language: "Shell", topics: [], stars: 3, license: null },
    ],
    pinned: ["tiny-reasoner", "quick-evals", "q4-notes", "gsm-hard-mini"],
    followsList: ["devansh", "lena-ortiz", "kofi-asante"],
    starredList: ["devansh/hindi-asr", "lena-ortiz/clean-crawl", "kofi-asante/edge-bench"],
    pace: [5, 0.62],
  },
  {
    username: "devansh",
    name: "Devansh Rao",
    avatarUrl: null,
    pronouns: null,
    bio: "Speech models for Indian languages. ASR, TTS and the datasets they need.",
    company: "Independent",
    location: "Bengaluru, India",
    timezone: "Asia/Kolkata",
    website: null,
    publicEmail: null,
    socials: [{ kind: "github", url: "https://github.com/example" }],
    status: null,
    badge: null,
    joinedAt: "2025-06-02T00:00:00Z",
    achievements: [A.data, A.pair, A.yolo],
    readme: null,
    repos: [
      { name: "hindi-asr", kind: "model", description: "Whisper-small fine-tuned on 600 h of Hindi speech.", language: "Python", topics: ["asr", "hindi", "whisper"], stars: 301, license: "MIT" },
      { name: "indic-speech-corpus", kind: "dataset", description: "Read speech in 9 Indian languages, with transcripts.", language: null, topics: ["speech", "indic"], stars: 144, license: "CC-BY-4.0" },
      { name: "tts-playground", kind: "code", description: "Gradio demo for comparing TTS voices side by side.", language: "TypeScript", topics: ["tts", "demo"], stars: 41, license: "MIT" },
      { name: "align-tools", kind: "code", description: "Forced alignment helpers for long audio.", language: "Rust", topics: ["audio"], stars: 22, license: "Apache-2.0" },
    ],
    pinned: ["hindi-asr", "indic-speech-corpus", "tts-playground", "align-tools"],
    followsList: ["mira-chen"],
    starredList: ["mira-chen/quick-evals", "mira-chen/tiny-reasoner"],
    pace: [3, 0.45],
  },
  {
    username: "lena-ortiz",
    name: "Lena Ortiz",
    avatarUrl: null,
    pronouns: "she/they",
    bio: "Data janitor. I clean web crawls so models don't have to read spam.",
    company: "@opencorpora",
    location: "Madrid, Spain",
    timezone: "Europe/Madrid",
    website: "https://example.com/lena",
    publicEmail: null,
    socials: [{ kind: "mastodon", url: "https://mastodon.social/@example" }],
    status: { emoji: "🌴", text: "On holiday until Jan 6", busy: true },
    badge: null,
    joinedAt: "2025-03-21T00:00:00Z",
    achievements: [A.data, A.early, A.quick],
    readme: "## clean data, happy models\n\nI maintain **clean-crawl** and a few filters that came out of it. Issues welcome.",
    repos: [
      { name: "clean-crawl", kind: "dataset", description: "Deduplicated, filtered Common Crawl slice in 12 languages.", language: null, topics: ["pretraining", "web"], stars: 520, license: "ODC-By" },
      { name: "spam-filter", kind: "model", description: "Small classifier that flags boilerplate and SEO spam.", language: "Python", topics: ["classification", "data-quality"], stars: 77, license: "MIT" },
      { name: "minhash-dedupe", kind: "code", description: "Fast near-duplicate detection.", language: "Go", topics: ["dedup"], stars: 63, license: "MIT" },
    ],
    pinned: ["clean-crawl", "spam-filter", "minhash-dedupe"],
    followsList: ["mira-chen", "devansh"],
    starredList: ["mira-chen/q4-notes"],
    pace: [4, 0.35],
  },
  {
    username: "kofi-asante",
    name: "Kofi Asante",
    avatarUrl: null,
    pronouns: "he/him",
    bio: "Edge inference. If it doesn't run on a Raspberry Pi I'm not interested.",
    company: null,
    location: "Accra, Ghana",
    timezone: "Africa/Accra",
    website: null,
    publicEmail: null,
    socials: [{ kind: "linkedin", url: "https://linkedin.com/in/example" }],
    status: null,
    badge: null,
    joinedAt: "2025-09-10T00:00:00Z",
    achievements: [A.ship],
    readme: null,
    repos: [
      { name: "edge-bench", kind: "code", description: "Latency and memory benchmarks on ARM boards.", language: "C++", topics: ["edge", "benchmarks"], stars: 95, license: "MIT" },
      { name: "pi-whisper", kind: "model", description: "Whisper-tiny int8 build tuned for the Pi 5.", language: "C++", topics: ["asr", "edge"], stars: 48, license: "MIT" },
    ],
    pinned: ["edge-bench", "pi-whisper"],
    followsList: ["mira-chen"],
    starredList: ["devansh/hindi-asr"],
    pace: [6, 0.5],
  },
  {
    username: "tomas-r",
    name: "",
    avatarUrl: null,
    pronouns: null,
    bio: "",
    company: null,
    location: null,
    timezone: null,
    website: null,
    publicEmail: null,
    socials: [],
    status: null,
    badge: null,
    joinedAt: "2026-11-28T00:00:00Z",
    achievements: [],
    readme: null,
    repos: [],
    pinned: [],
    followsList: [],
    starredList: ["mira-chen/tiny-reasoner"],
    pace: [1, 0.03],
  },
];

// ---------- deterministic numbers ----------

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY = 86_400_000;

function utcToday() {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

/** Every day from `from` to `to` (inclusive), with commits drawn from the seed. */
function daysBetween(s: Seed, from: Date, to: Date): ContributionDay[] {
  const joined = new Date(s.joinedAt).getTime();
  const out: ContributionDay[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
    const d = new Date(t);
    const r = rng(`${s.username}:${iso(d)}`);
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const active = t >= joined && r() < s.pace[1] * (weekend ? 0.45 : 1);
    out.push({ date: iso(d), count: active ? 1 + Math.floor(r() * r() * s.pace[0] * 3) : 0 });
  }
  return out;
}

function contributions(s: Seed, year?: number): Contributions {
  const today = utcToday();
  const from = year ? new Date(Date.UTC(year, 0, 1)) : new Date(today.getTime() - 364 * DAY);
  const to = year ? new Date(Math.min(Date.UTC(year, 11, 31), today.getTime())) : today;
  const days = daysBetween(s, from, to);
  const total = days.reduce((n, d) => n + d.count, 0);
  const r = rng(`${s.username}:mix:${year ?? "last"}`);
  const raw = [70 + r() * 25, 2 + r() * 6, 3 + r() * 10, r() * 12];
  const sum = raw.reduce((a, b) => a + b, 0);
  const [commits, repos, stars, reviews] = raw.map((v) => Math.round((v / sum) * 100));
  const firstYear = new Date(s.joinedAt).getUTCFullYear();
  const years = Array.from({ length: today.getUTCFullYear() - firstYear + 1 }, (_, i) => today.getUTCFullYear() - i);
  return { year: year ?? "last", total, days, years, breakdown: { commits, repos, stars, reviews } };
}

function timeline(s: Seed, c: Contributions): TimelineMonth[] {
  const byMonth = new Map<string, number>();
  for (const d of c.days) if (d.count) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + d.count);
  const months = [...byMonth.keys()].sort().reverse().slice(0, 4);
  const code = s.repos;
  const out: TimelineMonth[] = months.map((month, mi) => {
    const r = rng(`${s.username}:tl:${month}`);
    const total = byMonth.get(month)!;
    const picks = code.slice(0, Math.max(1, Math.min(code.length, 1 + Math.floor(r() * 3))));
    let left = total;
    const repos = picks.map((p, i) => {
      const n = i === picks.length - 1 ? left : Math.max(1, Math.round(left * (0.5 + r() * 0.3)));
      left -= n;
      return { name: `${s.username}/${p.name}`, count: n };
    });
    const events: TimelineMonth["events"] = picks.length ? [{ type: "commits", total, repos }] : [];
    if (mi === 1 && s.repos[0]) {
      const p = s.repos.at(-1)!;
      events.push({ type: "created", repos: [{ name: `${s.username}/${p.name}`, kind: p.kind, language: p.language, createdAt: `${month}-12T10:00:00Z` }] });
    }
    if (mi === 0 && s.starredList.length) events.push({ type: "starred", repos: s.starredList.slice(0, 2).map((fullName) => ({ fullName })) });
    return { month, events };
  });
  const jm = s.joinedAt.slice(0, 7);
  if (!out.some((m) => m.month === jm) && Date.now() - new Date(s.joinedAt).getTime() < 120 * DAY) {
    out.push({ month: jm, events: [{ type: "joined", date: s.joinedAt }] });
  }
  return out;
}

// ---------- shaped like the API ----------

function repoOf(s: Seed, r: Seed["repos"][number], i: number): RepoSummary {
  const updated = new Date(utcToday().getTime() - (i * 9 + (s.username.length % 5)) * DAY - 3_600_000 * (i + 2));
  return { ...r, owner: s.username, visibility: "public", updatedAt: updated.toISOString() };
}

const seedOf = (username: string) => SEEDS.find((s) => s.username === username.toLowerCase());
const followersOf = (username: string) => SEEDS.filter((s) => s.followsList.includes(username)).map((s) => s.username);

export function samplePerson(s: Seed, viewer?: string | null): PersonSummary {
  return {
    username: s.username,
    name: s.name,
    avatarUrl: s.avatarUrl,
    bio: s.bio,
    location: s.location,
    company: s.company,
    // Bigger than the five sample people alone, so the numbers look lived-in
    followers: followersOf(s.username).length + Math.floor(rng(s.username)() * 300 * (s.repos.length / 4)),
    repos: s.repos.length,
    isFollowing: viewer ? seedOf(viewer)?.followsList.includes(s.username) : undefined,
  };
}

export function sampleProfile(username: string, opts: { viewer?: string | null; year?: number } = {}): UserProfile | null {
  const s = seedOf(username);
  if (!s) return null;
  const repos = s.repos.map((r, i) => repoOf(s, r, i));
  const c = contributions(s, opts.year);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped from the public shape
  const { pinned, followsList, starredList, pace, repos: _all, ...rest } = s;
  return {
    ...rest,
    ...samplePerson(s, opts.viewer),
    following: followsList.length,
    stars: starredList.length,
    pinned: pinned.map((n) => repos.find((r) => r.name === n)!).filter(Boolean),
    contributions: c,
    timeline: timeline(s, c),
    isSelf: !!opts.viewer && opts.viewer === s.username,
    canFollow: true,
  };
}

export function sampleRepos(username: string): RepoSummary[] {
  const s = seedOf(username);
  return s ? s.repos.map((r, i) => repoOf(s, r, i)) : [];
}

export function sampleStars(username: string): RepoSummary[] {
  return (seedOf(username)?.starredList ?? []).flatMap((full) => {
    const [owner, name] = full.split("/");
    return sampleRepos(owner).filter((r) => r.name === name);
  });
}

export function sampleFollowers(username: string, viewer?: string | null): PersonSummary[] {
  return followersOf(username).map((u) => samplePerson(seedOf(u)!, viewer));
}

export function sampleFollowing(username: string, viewer?: string | null): PersonSummary[] {
  return (seedOf(username)?.followsList ?? []).map((u) => samplePerson(seedOf(u)!, viewer));
}

export function samplePeople(q = "", viewer?: string | null): PersonSummary[] {
  const needle = q.trim().toLowerCase();
  return SEEDS.filter((s) => !needle || [s.username, s.name, s.bio, s.location ?? ""].some((v) => v.toLowerCase().includes(needle))).map((s) =>
    samplePerson(s, viewer),
  );
}
