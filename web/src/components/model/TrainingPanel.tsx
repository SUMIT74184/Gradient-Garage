"use client";

import { useState } from "react";
import LineChart, { SERIES_COLORS } from "@/components/model/LineChart";
import { CodeBlock, DrawerSection, FactList, SampleNotice, StatTiles } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { TrainingReport } from "@/lib/types";

const usd = (n: number) => (n === 0 ? "$0" : n >= 1000 ? `$${new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n)}` : `$${n.toLocaleString("en")}`);
const duration = (h: number) => (h >= 1 ? `${hours(h)} h` : h * 60 >= 3 ? `${Math.round(h * 60)} min` : `${Math.max(1, Math.round(h * 3600))} s`);
const hours = (n: number) => (n >= 1000 ? new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n) : n.toLocaleString("en"));

const FINDING = {
  worked: { icon: "✓", label: "Worked", className: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  failed: { icon: "✕", label: "Didn't work", className: "border-red-400/30 bg-red-400/10 text-red-300" },
  note: { icon: "i", label: "Note", className: "border-line-strong bg-fg/5 text-soft" },
} as const;

/** 100% bar of the training data mix, 2px surface gaps between segments, legend with the shares. */
function DataMix({ mix }: { mix: NonNullable<TrainingReport["dataMix"]> }) {
  const total = mix.reduce((s, d) => s + d.share, 0) || 1;
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={mix.map((d) => `${d.name} ${d.share}%`).join(", ")}>
        {mix.map((d, i) => (
          <div
            key={d.name}
            title={`${d.name}: ${d.share}%`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(d.share / total) * 100}%`, background: SERIES_COLORS[i % SERIES_COLORS.length] }}
          />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {mix.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
            <span className="min-w-0 truncate font-mono text-xs text-soft" title={d.name}>
              {d.name}
            </span>
            {d.note && <span className="shrink-0 text-xs text-muted">· {d.note}</span>}
            <span className="ml-auto shrink-0 font-semibold tabular-nums text-fg">{d.share}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Hyperparameters({ params }: { params: Record<string, string | number | boolean> }) {
  const [copied, setCopied] = useState(false);
  // Alphabetical: the database doesn't keep key order, and it groups "sft.*" / "dpo.*" keys together
  const entries = Object.entries(params).sort(([a], [b]) => a.localeCompare(b));
  const yaml = entries.map(([k, v]) => `${k}: ${typeof v === "string" && /[:#]/.test(v) ? JSON.stringify(v) : v}`).join("\n");
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-sm">
        <tbody>
          {entries.map(([k, v]) => (
            <tr key={k} className="border-b border-line last:border-0">
              <th scope="row" className="w-1/2 px-3 py-1.5 text-left font-mono text-xs font-normal text-muted">
                {k}
              </th>
              <td className="px-3 py-1.5 font-mono text-xs text-fg">{String(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(yaml);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="w-full border-t border-line bg-surface-2 px-3 py-1.5 text-left text-xs text-muted hover:text-fg"
      >
        {copied ? "✓ Copied as YAML" : "Copy as YAML"}
      </button>
    </div>
  );
}

/** "How it was trained": cost and hardware, curves, data mix, hyperparameters, findings, how to reproduce. */
export default function TrainingPanel({ report, sample }: { report: TrainingReport; sample?: boolean }) {
  const tiles: [string, string][] = [];
  if (report.gpuHours !== undefined) tiles.push(["GPU hours", hours(report.gpuHours)]);
  if (report.wallClockHours !== undefined) tiles.push(["Wall clock", duration(report.wallClockHours)]);
  if (report.costUsd !== undefined) tiles.push(["Est. cost", usd(report.costUsd)]);

  return (
    <div className="space-y-10">
      {sample && <SampleNotice what="the training report" />}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {report.summary && <p className="text-base leading-relaxed text-soft">{report.summary}</p>}
          <FactList
            facts={[
              ["Method", report.method],
              ["Hardware", report.hardware],
              ["Framework", report.framework],
              ["Finished", report.trainedAt && formatDate(report.trainedAt)],
            ]}
          />
        </div>
        {tiles.length > 0 && <StatTiles stats={tiles} />}
      </div>

      {!!report.curves?.length && (
        <div className="grid gap-6 lg:grid-cols-2">
          {report.curves.map((c) => (
            <div key={c.title} className="min-w-0 rounded-xl border border-line bg-surface p-4">
              <LineChart title={c.title} xLabel={c.xLabel} series={c.series} />
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        {!!report.dataMix?.length && (
          <DrawerSection title="Data mix">
            <DataMix mix={report.dataMix} />
          </DrawerSection>
        )}
        {report.hyperparameters && Object.keys(report.hyperparameters).length > 0 && (
          <DrawerSection title="Hyperparameters">
            <Hyperparameters params={report.hyperparameters} />
          </DrawerSection>
        )}
      </div>

      {!!report.findings?.length && (
        <DrawerSection title="What worked, what didn't">
          <ul className="space-y-2">
            {report.findings.map((f, i) => {
              const m = FINDING[f.result] ?? FINDING.note;
              return (
                <li key={i} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${m.className}`}>
                    <span aria-hidden="true">{m.icon}</span>
                    {m.label}
                  </span>
                  <span className="leading-relaxed text-soft">{f.text}</span>
                </li>
              );
            })}
          </ul>
        </DrawerSection>
      )}

      {(report.command || report.logsUrl) && (
        <DrawerSection title="Reproduce the run">
          <div className="space-y-3">
            {report.command && <CodeBlock code={report.command} />}
            {report.logsUrl && (
              <a href={report.logsUrl} target="_blank" rel="noreferrer" className="inline-flex rounded-full border border-line-strong px-4 py-2 text-sm font-semibold text-fg hover:bg-fg/5">
                Training logs ↗
              </a>
            )}
          </div>
        </DrawerSection>
      )}
    </div>
  );
}
