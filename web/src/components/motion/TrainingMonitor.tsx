"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";
import { isPreview } from "@/lib/preview";
import type { MLModel } from "@/lib/types";

const W = 420;
const H = 150;
/** Frames the finished curve stays up before the replay starts again */
const HOLD = 30;

/** Last recorded value at or before `step`. */
const valueAt = (points: [number, number][], step: number) => points.findLast((p) => p[0] <= step)?.[1] ?? points[0][1];

/**
 * Replays the recorded training run of the first measured model that has one. Every number shown was
 * logged by that run; live runs are at /lab/live.
 */
export default function TrainingMonitor({ models }: { models: MLModel[] }) {
  const reduced = useReducedMotion();
  const model = models.find((m) => !isPreview(m) && (m.training?.curves?.[0]?.series[0]?.points.length ?? 0) > 2);
  const [main, ...others] = model?.training?.curves?.[0]?.series ?? [];
  const total = main?.points.length ?? 0;
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (reduced || !total) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % (total + HOLD)), 260);
    return () => clearInterval(id);
  }, [reduced, total]);

  if (!model || !main) return null;

  // Starts part-way so the first paint already shows a curve; the reduced-motion version is the full run
  const shown = reduced ? total : Math.min(total, 3 + ((frame + Math.floor(total / 2)) % (total + HOLD)));
  const values = main.points.slice(0, shown).map((p) => p[1]);
  const [step, loss] = main.points[shown - 1];
  const last = main.points[total - 1][0];
  const all = main.points.map((p) => p[1]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.15 + 0.01;
  const pts: [number, number][] = values.map((v, i) => [
    (i / (total - 1)) * W,
    8 + (1 - (v - lo + pad) / (hi - lo + pad * 2)) * (H - 16),
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  const area = `${line}L${lx.toFixed(1)},${H}L0,${H}Z`;

  const logs = main.points.slice(Math.max(0, shown - 6), shown);
  const rows = models.slice(0, 5);
  const active = Math.max(0, rows.indexOf(model));

  return (
    <div className="w-[1050px] max-w-none overflow-hidden rounded-xl border border-line-strong bg-[#141416]/95 font-mono text-[11px] text-soft shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur">
      {/* Title bar */}
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-fg/15" />
        <span className="size-2.5 rounded-full bg-fg/15" />
        <span className="size-2.5 rounded-full bg-fg/15" />
        <span className="ml-3 text-muted">
          <span className="text-fg/40">&gt;_</span> replaying {model.id}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-brand">
          <span className="size-1.5 animate-pulse rounded-full bg-brand" /> real run, replayed
        </span>
      </div>

      <div className="grid grid-cols-[1.15fr_1fr]">
        {/* Loss curve */}
        <div className="border-r border-line p-4">
          <div className="flex items-baseline justify-between">
            <span className="uppercase tracking-[0.2em] text-muted">train/loss</span>
            <span className="text-base text-gold-300 tabular-nums">{loss.toFixed(3)}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-[150px] w-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="tm-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--color-brand)" }} stopOpacity="0.35" />
                <stop offset="1" style={{ stopColor: "var(--color-brand)" }} stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgb(220 220 225 / 0.07)" strokeDasharray="3 5" />
            ))}
            <path d={area} fill="url(#tm-area)" />
            <path d={line} fill="none" className="stroke-brand-hover" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
            <circle cx={lx} cy={ly} r="6" className="fill-brand-hover" opacity="0.25" />
            <circle cx={lx} cy={ly} r="2.5" fill="#ffd989" />
          </svg>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {[
              ["step", step.toLocaleString("en-US")],
              ["done", `${Math.round((step / last) * 100)}%`],
              ["hardware", model.training?.hardware ?? "—"],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-md border border-line px-2.5 py-1.5">
                <div className="text-muted">{k}</div>
                <div className="truncate text-fg tabular-nums">{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Held-out losses + log */}
        <div className="flex flex-col p-4">
          <span className="uppercase tracking-[0.2em] text-muted">held-out loss</span>
          <div className="mt-3 space-y-2">
            {others.map((o) => {
              const v = valueAt(o.points, step);
              return (
                <div key={o.label} className="flex items-center gap-3">
                  <span className="w-40 truncate text-muted">{o.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fg/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-gold-600 via-brand to-gold-300 transition-[width] duration-300"
                      style={{ width: `${(v / Math.max(...o.points.map((p) => p[1]))) * 100}%` }}
                    />
                  </div>
                  <span className="w-9 text-right tabular-nums">{v.toFixed(2)}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex-1 space-y-1 overflow-hidden rounded-md border border-line bg-black/40 p-2.5">
            {logs.map(([st, v], i) => (
              <div key={st} className={`truncate ${i === logs.length - 1 ? "text-soft" : "text-muted"}`}>
                step={st} loss={v.toFixed(3)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Model table */}
      <div className="border-t border-line">
        <div className="grid grid-cols-[2fr_1.3fr_1fr_1fr_1.2fr] gap-4 px-4 py-2 uppercase tracking-[0.15em] text-muted">
          <span>model</span>
          <span>task</span>
          <span>params</span>
          <span>license</span>
          <span>status</span>
        </div>
        {rows.map((m, i) => (
          <div
            key={m.id}
            className={`grid grid-cols-[2fr_1.3fr_1fr_1fr_1.2fr] items-center gap-4 border-t border-line px-4 py-2 transition-colors duration-500 ${
              i === active ? "bg-brand/10 text-fg" : ""
            }`}
          >
            <span className="truncate">
              <span className={i === active ? "text-brand" : "text-fg/30"}>{i === active ? "▸ " : "  "}</span>
              {m.id}
            </span>
            <span className="truncate text-muted">{m.task}</span>
            <span className="tabular-nums">{m.params ?? "—"}</span>
            <span className="tabular-nums">{m.license}</span>
            <span className={i === active ? "text-brand" : "text-olive"}>
              {isPreview(m) ? "in training" : "✓ published"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
