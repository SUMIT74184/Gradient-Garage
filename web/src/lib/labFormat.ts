import type { Run } from "@/lib/lab-types";

/** Up to three decimals, without trailing zeros. */
export const num = (n: number) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : String(Number(n.toFixed(Math.abs(n) >= 100 ? 1 : 3))));

export const withUnit = (n: number, unit: string) => `${num(n)}${unit && !/^[%°]/.test(unit) ? " " : ""}${unit}`;

export function runTime(run: Pick<Run, "startedAt" | "finishedAt" | "lastSeenAt">) {
  const end = run.finishedAt ?? run.lastSeenAt;
  if (!run.startedAt || !end) return "—";
  const s = Math.max(0, Math.round((Date.parse(end) - Date.parse(run.startedAt)) / 1000));
  if (s < 120) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 120) return `${m} min`;
  const h = m / 60;
  return h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`;
}

/** "train_loss" → "Train loss" */
export const metricLabel = (key: string) => {
  const s = key.replace(/[_/]+/g, " ").trim();
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\b(wer|cer|f1|lr|gpu|cpu|bleu|mmlu)\b/gi, (a) => a.toUpperCase());
};
