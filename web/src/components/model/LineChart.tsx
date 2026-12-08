"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Categorical series colours, in fixed order (never cycled or re-ranked). The dark-mode steps
 * of the dataviz reference palette, starting at orange so "train" matches the site's accent.
 * Validated on the #161618 surface: lightness band, chroma, CVD and normal-vision separation, contrast.
 */
export const SERIES_COLORS = ["#e76624", "#338ced", "#00a888", "#d28e05", "#e24d8b", "#9887ef"];

export type Series = { label: string; points: [number, number][] };

const H = 220;
const PAD = { top: 12, right: 56, bottom: 28, left: 44 };

/** About `count` round tick values covering [min, max]. */
function niceTicks(min: number, max: number, count = 4) {
  if (min === max) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

const fmt = (v: number) => {
  const a = Math.abs(v);
  if (a >= 10_000) return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  if (a >= 100) return Math.round(v).toLocaleString("en");
  if (a >= 10) return v.toFixed(1).replace(/\.0$/, "");
  return v.toFixed(a >= 1 ? 2 : 3).replace(/\.?0+$/, "");
};

/** Nearest point of a series to `x` (points are sorted by x). */
function nearest(points: [number, number][], x: number) {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] < x) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo][0] - x) <= Math.abs(points[hi][0] - x) ? points[lo] : points[hi];
}

/** Multi-series line chart with a crosshair tooltip, keyboard stepping and a data table. */
export default function LineChart({ title, series, xLabel }: { title: string; series: Series[]; xLabel?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = useMemo(
    () => series.map((s) => ({ ...s, points: [...s.points].sort((a, b) => a[0] - b[0]) })).filter((s) => s.points.length),
    [series],
  );
  // Every x any series has; the crosshair and arrow keys step through these
  const xs = useMemo(() => [...new Set(data.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b), [data]);

  if (!data.length) return null;

  const allY = data.flatMap((s) => s.points.map((p) => p[1]));
  const [x0, x1] = [xs[0], xs[xs.length - 1]];
  const yMin = Math.min(...allY);
  const yMax = Math.max(...allY);
  const pad = (yMax - yMin || Math.abs(yMax) || 1) * 0.08;
  const yTicks = niceTicks(yMin - pad, yMax + pad);
  const [y0, y1] = [Math.min(yTicks[0], yMin), Math.max(yTicks[yTicks.length - 1], yMax)];
  const xTicks = niceTicks(x0, x1, Math.max(2, Math.floor(width / 110)));

  const iw = width - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const sx = (x: number) => PAD.left + (x1 === x0 ? iw / 2 : ((x - x0) / (x1 - x0)) * iw);
  const sy = (y: number) => PAD.top + (y1 === y0 ? ih / 2 : (1 - (y - y0) / (y1 - y0)) * ih);

  const ends = data.map((s, i) => ({ i, y: sy(s.points[s.points.length - 1][1]) }));
  // End labels only when they sit well apart; otherwise the legend and tooltip carry them
  const endsApart = ends.every((a, j) => ends.every((b, k) => j === k || Math.abs(a.y - b.y) >= 14));

  const ax = active === null ? null : xs[active];
  const readout = ax === null ? [] : data.map((s, i) => ({ s, i, p: nearest(s.points, ax) }));

  const pick = (clientX: number) => {
    const box = wrap.current!.getBoundingClientRect();
    const x = x0 + ((clientX - box.left - PAD.left) / iw) * (x1 - x0);
    let best = 0;
    for (let k = 1; k < xs.length; k++) if (Math.abs(xs[k] - x) < Math.abs(xs[best] - x)) best = k;
    setActive(best);
  };

  const tipLeft = ax === null ? 0 : sx(ax);

  return (
    <figure className="min-w-0">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-semibold text-fg">{title}</span>
        {data.length > 1 && (
          <span className="flex flex-wrap gap-3 text-xs text-soft">
            {data.map((s, i) => (
              <span key={s.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-0.5 w-3.5 rounded-full" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>

      <div ref={wrap} className="relative mt-3 w-full min-w-0">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${title}. ${data.map((s) => `${s.label} ends at ${fmt(s.points[s.points.length - 1][1])}`).join(", ")}. Use the arrow keys to read values.`}
          tabIndex={0}
          className="block max-w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          onPointerMove={(e) => pick(e.clientX)}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? xs.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              const d = e.key === "ArrowLeft" ? -1 : 1;
              setActive((a) => Math.min(xs.length - 1, Math.max(0, (a ?? xs.length - 1) + d)));
            } else if (e.key === "Home" || e.key === "End") {
              e.preventDefault();
              setActive(e.key === "Home" ? 0 : xs.length - 1);
            }
          }}
        >
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={PAD.left} x2={width - PAD.right} y1={sy(t)} y2={sy(t)} strokeWidth={1} className="stroke-fg/8" />
              <text x={PAD.left - 8} y={sy(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                {fmt(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            // A tick at the right edge anchors right, so it never runs into the axis label
            <text key={`x${t}`} x={sx(t)} y={H - 8} textAnchor={sx(t) > width - PAD.right - 20 ? "end" : "middle"} className="fill-muted text-[11px] tabular-nums">
              {fmt(t)}
            </text>
          ))}
          {xLabel && (
            <text x={width - PAD.right} y={H - 8} dx={8} className="fill-muted text-[11px]">
              {xLabel}
            </text>
          )}

          {data.map((s, i) => (
            <path
              key={s.label}
              d={s.points.map(([x, y], k) => `${k ? "L" : "M"}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join("")}
              fill="none"
              stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* End markers with a surface ring, and the end value when labels don't collide */}
          {data.map((s, i) => {
            const [x, y] = s.points[s.points.length - 1];
            return (
              <g key={`end-${s.label}`}>
                <circle cx={sx(x)} cy={sy(y)} r={4} fill={SERIES_COLORS[i % SERIES_COLORS.length]} strokeWidth={2} className="stroke-surface" />
                {endsApart && (
                  <text x={sx(x) + 9} y={sy(y)} dy="0.32em" className="fill-soft text-[11px] font-medium tabular-nums">
                    {fmt(y)}
                  </text>
                )}
              </g>
            );
          })}

          {ax !== null && (
            <g pointerEvents="none">
              <line x1={sx(ax)} x2={sx(ax)} y1={PAD.top} y2={PAD.top + ih} strokeWidth={1} className="stroke-fg/30" />
              {readout.map(({ s, i, p }) => (
                <circle key={s.label} cx={sx(p[0])} cy={sy(p[1])} r={4} fill={SERIES_COLORS[i % SERIES_COLORS.length]} strokeWidth={2} className="stroke-surface" />
              ))}
            </g>
          )}
        </svg>

        {ax !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 min-w-32 rounded-lg border border-line-strong bg-ink/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
            style={tipLeft > width / 2 ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
          >
            <div className="mb-1 text-muted">
              {xLabel ?? "x"} {fmt(ax)}
            </div>
            {readout.map(({ s, i, p }) => (
              <div key={s.label} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
                <span className="font-semibold tabular-nums text-fg">{fmt(p[1])}</span>
                <span className="text-muted">{s.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted hover:text-fg">View data</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-surface-2 text-muted">
              <tr>
                <th className="px-3 py-1.5 font-medium">{xLabel ?? "x"}</th>
                {data.map((s) => (
                  <th key={s.label} className="px-3 py-1.5 font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-soft">
              {xs.map((x) => (
                <tr key={x} className="border-t border-line">
                  <td className="px-3 py-1">{fmt(x)}</td>
                  {data.map((s) => {
                    const p = s.points.find((q) => q[0] === x);
                    return (
                      <td key={s.label} className="px-3 py-1">
                        {p ? fmt(p[1]) : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
