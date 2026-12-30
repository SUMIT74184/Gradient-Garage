"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { KindBadge } from "@/components/ModelCard";
import ModelCover from "@/components/ModelCover";
import { ReproducibleBadge, isReproducible } from "@/components/model/EvalsPanel";
import { SampleTag } from "@/components/ui";
import { useSections } from "@/components/SiteContentProvider";
import { href as sectionAnchor } from "@/config/sections";
import { MAX_COMPARE, compareHref } from "@/lib/compare";
import { formatCompact, formatDate, formatScore, formatTask } from "@/lib/format";
import { formatGB, inferenceGB, parseParams, smallestGpu } from "@/lib/hardware";
import { itemHref } from "@/lib/itemRoutes";
import { countOf, isPreview } from "@/lib/preview";
import type { Benchmark, Hub, MLModel } from "@/lib/types";

type Row = { label: string; cells: ReactNode[]; /** comparable text per column, to spot rows that differ */ keys: string[] };

const usd = (n?: number) => (n === undefined ? "" : n >= 1000 ? `$${formatCompact(n)}` : `$${n}`);

function row(label: string, models: MLModel[], get: (m: MLModel) => ReactNode, key?: (m: MLModel) => string): Row {
  const cells = models.map(get);
  return { label, cells, keys: models.map((m, i) => (key ? key(m) : String(typeof cells[i] === "string" || typeof cells[i] === "number" ? cells[i] : ""))) };
}

const findBench = (m: MLModel, name: string) => m.benchmarks?.find((b) => b.name.toLowerCase() === name.toLowerCase());

/** One benchmark across the columns: score, change vs the first column, and the best one marked. */
function benchRow(name: string, models: MLModel[]): Row {
  const found = models.map((m) => findBench(m, name));
  const ref = found.find(Boolean)!;
  const lower = !!ref.lowerIsBetter;
  // Sample scores are shown but never win
  const comparable = found.filter((b, i): b is Benchmark => !!b && b.unit === ref.unit && !isPreview(models[i]));
  const best = comparable.length > 1 ? (lower ? Math.min : Math.max)(...comparable.map((b) => b.score)) : null;
  const first = found[0];
  const cells = found.map((b, i) => {
    if (!b)
      return (
        <span key={i} className="text-muted">
          —
        </span>
      );
    const sample = isPreview(models[i]);
    const d = i > 0 && first && first.unit === b.unit && !sample && !isPreview(models[0]) ? b.score - first.score : null;
    const better = d !== null && (lower ? d < 0 : d > 0);
    return (
      <span key={i} className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold tabular-nums text-gold-300">{formatScore(b.score, b.unit)}</span>
        {sample && <SampleTag />}
        {best !== null && !sample && b.score === best && b.unit === ref.unit && (
          <span className="rounded border border-gold-400/40 bg-gold-400/10 px-1.5 py-px text-[10px] font-medium text-gold-300">Best</span>
        )}
        {!sample && isReproducible(b) && <ReproducibleBadge compact />}
        {d !== null && Math.abs(d) > 1e-9 && (
          <span className={`text-xs tabular-nums ${better ? "text-emerald-300" : "text-red-300"}`}>
            <span aria-hidden="true">{better ? "▲" : "▼"}</span> {d > 0 ? "+" : "−"}
            {formatScore(Math.abs(d), b.unit === "%" ? "" : b.unit)}
            <span className="sr-only"> vs the first column</span>
          </span>
        )}
      </span>
    );
  });
  return { label: `${name}${lower ? " ↓" : ""}`, cells, keys: found.map((b) => (b ? `${b.score}${b.unit ?? ""}` : "")) };
}

function Suggestions({ hub, onPick }: { hub: Hub; onPick: (ids: string[]) => void }) {
  const byId = new Map(hub.models.map((m) => [m.id.toLowerCase(), m]));
  const pairs = hub.models
    .filter((m) => m.baseModel && byId.has(m.baseModel.toLowerCase()))
    .map((m) => [byId.get(m.baseModel!.toLowerCase())!, m] as const);
  // Plus the checkpoints that share a task, when there are several
  const tasks = new Map<string, MLModel[]>();
  for (const m of hub.models) tasks.set(m.task, [...(tasks.get(m.task) ?? []), m]);
  const byTask = [...tasks.values()].filter((g) => g.length > 1);
  if (!pairs.length && !byTask.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-fg">Try one of these</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {pairs.map(([base, ft]) => (
          <button key={ft.id} type="button" onClick={() => onPick([base.id, ft.id])} className="rounded-lg border border-line px-3 py-1.5 text-sm text-soft transition hover:border-brand/40 hover:text-fg">
            {base.name} <span className="text-brand">→</span> {ft.name}
          </button>
        ))}
        {byTask.map((g) => (
          <button
            key={g[0].task}
            type="button"
            onClick={() => onPick(g.slice(0, MAX_COMPARE).map((m) => m.id))}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-soft transition hover:border-brand/40 hover:text-fg"
          >
            Every {formatTask(g[0].task).toLowerCase()} checkpoint
          </button>
        ))}
      </div>
    </div>
  );
}

/** /compare: up to four checkpoints side by side. The selection lives in the URL, so it can be shared. */
export default function ComparePage({ hub, initial }: { hub: Hub; initial: string[] }) {
  const sections = useSections();
  const [ids, setIds] = useState(initial);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const models = ids.map((id) => hub.models.find((m) => m.id === id)).filter((m): m is MLModel => !!m);

  const update = (next: string[]) => {
    const unique = [...new Set(next)].slice(0, MAX_COMPARE);
    setIds(unique);
    window.history.replaceState(window.history.state, "", compareHref(unique));
  };

  const benchNames = [...new Map(models.flatMap((m) => m.benchmarks ?? []).map((b) => [b.name.toLowerCase(), b.name])).values()];
  const withTraining = models.some((m) => m.training);
  const withParams = models.some((m) => parseParams(m.params));

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "Overview",
      rows: [
        row("Task", models, (m) => formatTask(m.task)),
        row("Kind", models, (m) => <KindBadge kind={m.kind} />, (m) => m.kind),
        row("Parameters", models, (m) => m.params ?? "—"),
        row(
          "Base model",
          models,
          (m) => {
            if (!m.baseModel) return "—";
            const own = hub.models.find((x) => x.id.toLowerCase() === m.baseModel!.toLowerCase());
            return own ? (
              <Link href={itemHref("model", own.id)} className="text-brand-hover hover:underline">
                {own.name}
              </Link>
            ) : (
              <span className="font-mono text-xs">{m.baseModel}</span>
            );
          },
          (m) => m.baseModel ?? "",
        ),
        row("License", models, (m) => m.license),
        row("Framework", models, (m) => m.library ?? "—"),
        row("Downloads", models, (m) => countOf(m, m.downloads, formatCompact)),
        row("Likes", models, (m) => countOf(m, m.likes, formatCompact)),
        row("Updated", models, (m) => formatDate(m.updatedAt)),
      ],
    },
    ...(benchNames.length ? [{ title: "Benchmarks", rows: benchNames.map((n) => benchRow(n, models)) }] : []),
    ...(withTraining
      ? [
          {
            title: "Training",
            rows: [
              row("Method", models, (m) => m.training?.method ?? "—"),
              row("Hardware", models, (m) => m.training?.hardware ?? "—"),
              row("GPU hours", models, (m) => (m.training?.gpuHours !== undefined && !isPreview(m) ? formatCompact(m.training.gpuHours) : "—")),
              row("Est. cost", models, (m) => (!isPreview(m) && usd(m.training?.costUsd)) || "—"),
              row("Data", models, (m) => m.training?.dataMix?.map((d) => `${d.name} (${d.share}%)`).join(", ") || m.datasets?.join(", ") || "—"),
            ],
          },
        ]
      : []),
    ...(withParams
      ? [
          {
            title: "Hardware",
            rows: [
              row("Memory · FP16", models, (m) => {
                const p = parseParams(m.params);
                return p ? formatGB(inferenceGB(p, 2)) : "—";
              }),
              row("Memory · 4-bit", models, (m) => {
                const p = parseParams(m.params);
                return p ? formatGB(inferenceGB(p, 0.5)) : "—";
              }),
              row("Smallest GPU (FP16)", models, (m) => {
                const p = parseParams(m.params);
                return p ? (smallestGpu(inferenceGB(p, 2))?.label ?? "Multi-GPU") : "—";
              }),
            ],
          },
        ]
      : []),
  ];

  const differs = (r: Row) => new Set(r.keys).size > 1;
  const available = hub.models.filter((m) => !ids.includes(m.id));

  return (
    <div className="space-y-8">
      <header>
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <Link href={`/${sectionAnchor("model")}`} className="hover:text-brand-hover">
            {sections.model.label}
          </Link>{" "}
          <span className="text-fg/25">/</span> <span className="text-soft">Compare</span>
        </nav>
        <h1 className="display mt-3 text-3xl font-semibold text-fg md:text-4xl">Compare {sections.model.label.toLowerCase()}</h1>
        <p className="mt-2 text-sm text-muted">
          Up to {MAX_COMPARE} side by side. Score changes are against the first column. The page address keeps this selection, so you can share it.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {models.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 py-1 pl-3 pr-1 text-sm text-fg">
            {m.name}
            <button type="button" onClick={() => update(ids.filter((i) => i !== m.id))} aria-label={`Remove ${m.name}`} className="rounded px-1.5 text-muted hover:bg-fg/10 hover:text-fg">
              ×
            </button>
          </span>
        ))}
        {ids.length < MAX_COMPARE && (
          <select
            value=""
            onChange={(e) => e.target.value && update([...ids, e.target.value])}
            aria-label="Add a checkpoint"
            className="cursor-pointer rounded-lg border border-dashed border-line-strong bg-transparent px-3 py-1.5 text-sm text-muted outline-none hover:text-fg focus:border-brand/60"
          >
            <option value="">+ Add a checkpoint…</option>
            {available.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {formatTask(m.task)}
              </option>
            ))}
          </select>
        )}
        {models.length > 1 && (
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm text-soft">
            <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
            Only differences
          </label>
        )}
      </div>

      {models.length < 2 && <Suggestions hub={hub} onPick={update} />}

      {models.length > 0 && (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          {/* Fixed layout: every checkpoint gets an equal column */}
          <table className="w-full table-fixed border-collapse text-sm" style={{ minWidth: 176 + models.length * 240 }}>
            <thead>
              <tr className="align-top">
                <th className="sticky left-0 z-10 w-44 min-w-44 bg-ink" />
                {models.map((m) => (
                  <th key={m.id} scope="col" className="border-l border-line p-3 text-left font-normal">
                    <Link href={itemHref("model", m.id)} className="group block">
                      <ModelCover model={m} className="aspect-[25/6] w-full" />
                      {isPreview(m) && (
                        <span className="mt-2 block text-xs text-gold-300">In training: scores and training details are samples</span>
                      )}
                      <span className="mt-2 block font-semibold text-fg group-hover:text-brand-hover">{m.name}</span>
                      <span className="block truncate font-mono text-xs text-muted">{m.id}</span>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const rows = onlyDiff && models.length > 1 ? g.rows.filter(differs) : g.rows;
                if (!rows.length) return null;
                return (
                  <Fragment key={g.title}>
                    <tr>
                      <th colSpan={models.length + 1} scope="colgroup" className="border-t border-line bg-surface-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted">
                        {g.title}
                      </th>
                    </tr>
                    {rows.map((r) => (
                      <tr key={r.label} className="border-t border-line">
                        <th scope="row" className="sticky left-0 z-10 bg-ink px-3 py-2.5 text-left text-xs font-medium text-muted">
                          {r.label}
                        </th>
                        {r.cells.map((c, i) => (
                          <td key={i} className="border-l border-line px-3 py-2.5 align-top text-soft">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
