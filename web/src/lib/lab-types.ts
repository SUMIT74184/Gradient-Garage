/** Shapes returned by the API's /lab routes (api/app/services/lab.py). Safe to import from client components. */

export type RunStatus = "scheduled" | "live" | "finished" | "failed" | "stopped";
export type RunPoint = {
  id: number;
  step: number;
  metrics: Record<string, number>;
  system: { cpu?: number; gpu?: number[]; gpuMemory?: number[] } | null;
  at: string;
};
export type FindingKind = "worked" | "failed" | "note";
export type RunNote = { id: number; kind: FindingKind; text: string; step: number | null; at: string };
export type Guesses = {
  count: number;
  mine: number | null;
  myRank: number | null;
  median: number | null;
  closest: { name: string | null; value: number; mine: boolean }[];
};
export type Run = {
  slug: string;
  title: string;
  description: string;
  modelSlug: string | null;
  hardware: string;
  config: Record<string, string | number | boolean>;
  totalSteps: number | null;
  lastStep: number;
  metricName: string;
  metricUnit: string;
  lowerIsBetter: boolean;
  finalScore: number | null;
  status: RunStatus;
  /** Live, but nothing has arrived for ten minutes */
  silent: boolean;
  guessesOpen: boolean;
  startedAt: string | null;
  lastSeenAt: string | null;
  finishedAt: string | null;
};
export type RunSummary = Run & { guessCount: number; spark: [number, number][] };
export type RunDetail = Run & { owner: string | null; points: RunPoint[]; notes: RunNote[]; guesses: Guesses };

export type Finding = {
  id: string;
  source: "report" | "run";
  result: FindingKind;
  text: string;
  model: { slug: string; name: string } | null;
  run: { slug: string; title: string } | null;
  step: number | null;
  at: string | null;
};
export type Findings = {
  items: Finding[];
  total: number;
  counts: Record<FindingKind, number>;
  models: { slug: string; name: string }[];
};

export type Rerun = {
  id: string;
  model: string;
  modelName: string;
  benchmark: string;
  publishedScore: number;
  score: number;
  difference: number;
  matches: boolean;
  byTeam: boolean;
  by: string | null;
  hardware: string;
  outputsUrl: string | null;
  notes: string;
  status: "pending" | "accepted" | "rejected";
  at: string;
};
/** model id → benchmark → independent, accepted re-runs of the current score */
export type RerunSummary = Record<string, Record<string, { reruns: number; matching: number; maxDifference: number }>>;
export type Reruns = { summary: RerunSummary; items: Rerun[] };

export type BlindNext = {
  total: number;
  done: number;
  pair: { id: string; question: string; prompt: string; left: string; right: string } | null;
};
export type BlindReveal = { choice: "base" | "tuned" | "tie"; tunedSide: "left" | "right"; baseSlug: string; tunedSlug: string };
export type BlindResult = {
  baseSlug: string;
  tunedSlug: string;
  pairs: number;
  votes: number;
  needed: number;
  tuned: number | null;
  base: number | null;
  tie: number | null;
  share: number | null;
  low: number | null;
  high: number | null;
};
export type BlindPairRow = {
  id: string;
  baseSlug: string;
  tunedSlug: string;
  question: string;
  prompt: string;
  baseOutput: string;
  tunedOutput: string;
  active: boolean;
  votes: number;
};
