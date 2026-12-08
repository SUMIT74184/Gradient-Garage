"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { Contributions } from "@/lib/profile-types";

/** One hue, dim → bright on the dark surface. Level 0 is "no activity". */
const LEVELS = [
  "rgb(220 220 225 / 0.07)",
  "color-mix(in srgb, var(--color-brand) 32%, var(--color-ink))",
  "color-mix(in srgb, var(--color-brand) 55%, var(--color-ink))",
  "color-mix(in srgb, var(--color-brand) 82%, var(--color-ink))",
  "var(--color-brand-hover)",
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CELL = 11;
const GAP = 3;

const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** Quartiles of the non-zero days, like GitHub, so one huge day doesn't wash out the rest. */
function thresholds(counts: number[]) {
  const nz = counts.filter(Boolean).sort((a, b) => a - b);
  if (!nz.length) return [1, 1, 1];
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  return [q(0.25), q(0.5), q(0.75)];
}

export default function ContributionCalendar({ data, username }: { data: Contributions; username: string }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const { weeks, monthLabels, level, monthTotals } = useMemo(() => {
    const t = thresholds(data.days.map((d) => d.count));
    const level = (n: number) => (n === 0 ? 0 : n <= t[0] ? 1 : n <= t[1] ? 2 : n <= t[2] ? 3 : 4);
    // Columns are weeks starting on Sunday; pad the first one so weekdays line up
    const lead = data.days.length ? new Date(`${data.days[0].date}T00:00:00Z`).getUTCDay() : 0;
    const cells = [...Array(lead).fill(null), ...data.days];
    const weeks: ((typeof data.days)[number] | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    const monthLabels: { col: number; label: string }[] = [];
    weeks.forEach((w, col) => {
      const first = w.find((d) => d && d.date.endsWith("-01")) ?? (col === 0 ? w.find(Boolean) : null);
      if (first) {
        const m = Number(first.date.slice(5, 7)) - 1;
        // Skip a label that would collide with the previous one
        if (!monthLabels.length || col - monthLabels.at(-1)!.col >= 3) monthLabels.push({ col, label: MONTHS[m] });
      }
    });
    const monthTotals = new Map<string, number>();
    for (const d of data.days) monthTotals.set(d.date.slice(0, 7), (monthTotals.get(d.date.slice(0, 7)) ?? 0) + d.count);
    return { weeks, monthLabels, level, monthTotals };
  }, [data]);

  const width = weeks.length * (CELL + GAP);
  const show = (e: React.MouseEvent<SVGRectElement>, count: number, date: string) => {
    const r = (e.target as SVGRectElement).getBoundingClientRect();
    const b = box.current!.getBoundingClientRect();
    setTip({
      x: r.left - b.left + r.width / 2 + box.current!.scrollLeft,
      y: r.top - b.top,
      text: `${count === 0 ? "No" : count} contribution${count === 1 ? "" : "s"} on ${dateLabel(date)}`,
    });
  };

  const yearLink = (y: number | "last") => (y === "last" ? `/${username}` : `/${username}?year=${y}`);
  const heading =
    data.year === "last"
      ? `${data.total.toLocaleString("en-US")} contributions in the last year`
      : `${data.total.toLocaleString("en-US")} contributions in ${data.year}`;

  return (
    <section aria-labelledby="contrib-h">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="contrib-h" className="text-base text-fg">
            {heading}
          </h2>
          {data.years.length > 0 && (
            <nav aria-label="Contribution year">
              <ul className="inline-flex flex-wrap gap-0.5 rounded-lg border border-line bg-surface p-0.5 text-xs">
                {(["last", ...data.years] as const).map((y) => {
                  const active = data.year === y;
                  return (
                    <li key={y}>
                      <Link
                        href={yearLink(y)}
                        scroll={false}
                        aria-current={active ? "page" : undefined}
                        className={`block whitespace-nowrap rounded-md px-2.5 py-1 tabular-nums transition-colors ${
                          active ? "bg-fg/10 font-medium text-fg" : "text-muted hover:bg-fg/5 hover:text-fg"
                        }`}
                      >
                        {y === "last" ? "Last 12 months" : y}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div ref={box} className="relative overflow-x-auto pb-1" onMouseLeave={() => setTip(null)}>
            <svg width={width + 30} height={7 * (CELL + GAP) + 18} role="img" aria-label={`${heading}. Monthly totals are in the table below.`} className="block">
              {monthLabels.map((m) => (
                <text key={m.col} x={30 + m.col * (CELL + GAP)} y={10} className="fill-muted text-[10px]">
                  {m.label}
                </text>
              ))}
              {["Mon", "Wed", "Fri"].map((d, i) => (
                <text key={d} x={0} y={18 + (i * 2 + 1) * (CELL + GAP) + CELL - 2} className="fill-muted text-[10px]">
                  {d}
                </text>
              ))}
              <g transform="translate(30 18)">
                {weeks.map((w, col) =>
                  w.map((d, row) =>
                    d ? (
                      <rect
                        key={d.date}
                        x={col * (CELL + GAP)}
                        y={row * (CELL + GAP)}
                        width={CELL}
                        height={CELL}
                        rx={2.5}
                        style={{ fill: LEVELS[level(d.count)] }}
                        stroke="rgb(255 255 255 / 0.04)"
                        onMouseEnter={(e) => show(e, d.count, d.date)}
                      />
                    ) : null,
                  ),
                )}
              </g>
            </svg>
            {tip && (
              <div
                role="tooltip"
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line-strong bg-surface-2 px-2 py-1 text-xs text-fg shadow-lg"
                style={{ left: tip.x, top: tip.y - 6 }}
              >
                {tip.text}
              </div>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-4 text-xs text-muted">
            <span>Each square is one day; brighter means more activity.</span>
            <span className="inline-flex shrink-0 items-center gap-1" aria-hidden="true">
              Less
              {LEVELS.map((c) => (
                <span key={c} className="size-[11px] rounded-[2.5px]" style={{ background: c }} />
              ))}
              More
            </span>
          </div>
          <table className="sr-only">
            <caption>Contributions per month</caption>
            <tbody>
              {[...monthTotals].map(([m, n]) => (
                <tr key={m}>
                  <th scope="row">{`${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`}</th>
                  <td>{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
