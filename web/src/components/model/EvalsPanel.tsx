"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import CopyCommand from "@/components/CopyCommand";
import RerunForm from "@/components/model/RerunForm";
import { CodeBlock, SampleNotice, SampleTag } from "@/components/ui";
import { formatDate, formatScore } from "@/lib/format";
import { itemHref } from "@/lib/itemRoutes";
import { num } from "@/lib/labFormat";
import type { Reruns } from "@/lib/lab-types";
import { isPreview } from "@/lib/preview";
import type { Benchmark, Hub, MLModel } from "@/lib/types";

export const isReproducible = (b: Benchmark) => !!b.command?.trim();

/** Small "✓ Reproducible" marker used next to scores across the site. */
export function ReproducibleBadge({ compact }: { compact?: boolean }) {
  return (
    <span
      title="The exact command that produced this score is published"
      className="inline-flex items-center gap-1 rounded border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-px text-[10px] font-medium text-emerald-300"
    >
      <span aria-hidden="true">✓</span>
      {compact ? <span className="sr-only">Reproducible</span> : "Reproducible"}
    </span>
  );
}

/** Score change against the base model: an arrow and sign carry the direction, not colour alone. */
function Delta({ b, base }: { b: Benchmark; base?: Benchmark }) {
  if (!base || base.unit !== b.unit) return <span className="text-muted">—</span>;
  const d = b.score - base.score;
  if (Math.abs(d) < 1e-9) return <span className="text-muted">±0</span>;
  const better = b.lowerIsBetter ? d < 0 : d > 0;
  return (
    <span className={`tabular-nums ${better ? "text-emerald-300" : "text-red-300"}`}>
      <span aria-hidden="true">{better ? "▲" : "▼"} </span>
      {d > 0 ? "+" : "−"}
      {formatScore(Math.abs(d), b.unit === "%" ? " pts" : b.unit)}
      <span className="sr-only">{better ? " better" : " worse"} than the base model</span>
    </span>
  );
}

/** Every score with how it was produced, so anyone can re-run it. */
export default function EvalsPanel({ model, hub, lab }: { model: MLModel; hub: Hub; lab?: { reruns: Reruns | null; siteUrl: string } }) {
  const sample = isPreview(model);
  const summary = lab?.reruns?.summary[model.id];
  const benches = model.benchmarks ?? [];
  const [open, setOpen] = useState<string | null>(benches.find(isReproducible)?.name ?? null);
  const base = model.baseModel ? hub.models.find((m) => m.id.toLowerCase() === model.baseModel!.toLowerCase()) : undefined;
  const baseScore = (name: string) => base?.benchmarks?.find((b) => b.name.toLowerCase() === name.toLowerCase());
  const reproducible = benches.filter(isReproducible).length;
  // The harness, when its first word names one of the site's toolkit libraries
  const harness = hub.libraries.find((l) => benches.some((b) => b.command?.trim().split(/\s+/)[0] === l.id));

  return (
    <div className="space-y-6">
      {sample && <SampleNotice what="every score" />}
      {!sample && <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line bg-surface p-4">
        <div>
          <div className="text-2xl font-semibold tabular-nums text-fg">
            {reproducible} <span className="text-base font-normal text-muted">of {benches.length}</span>
          </div>
          <div className="text-xs text-muted">scores published with the command that produced them</div>
        </div>
        <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-fg/5" aria-hidden="true">
          <div className="h-full rounded-full bg-emerald-400/70" style={{ width: `${benches.length ? (reproducible / benches.length) * 100 : 0}%` }} />
        </div>
        {harness && (
          <div className="flex w-full flex-wrap items-center gap-3 border-t border-line pt-3 text-sm text-soft sm:w-auto sm:border-0 sm:pt-0">
            <span>
              Harness:{" "}
              <Link href={itemHref("library", harness.id)} className="font-mono text-brand-hover hover:underline">
                {harness.name}
              </Link>
            </span>
            <CopyCommand command={harness.install} />
          </div>
        )}
      </div>}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Benchmark</th>
              <th className="px-4 py-2 text-right font-medium">Score</th>
              {base && <th className="px-4 py-2 text-right font-medium">vs {base.name}</th>}
              <th className="px-4 py-2 font-medium">Measured</th>
              <th className="px-4 py-2 font-medium">Provenance</th>
            </tr>
          </thead>
          <tbody>
            {benches.map((b) => {
              const isOpen = open === b.name;
              const repro = isReproducible(b);
              return (
                <Fragment key={b.name}>
                  <tr className="border-t border-line">
                    <td className="px-4 py-2.5 text-fg">
                      {b.name}
                      {b.lowerIsBetter && <span className="text-xs text-muted"> · lower is better</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-gold-300">{formatScore(b.score, b.unit)}</td>
                    {base && (
                      <td className="px-4 py-2.5 text-right text-xs">
                        <Delta b={b} base={baseScore(b.name)} />
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-xs text-muted">{b.evaluatedAt && !sample ? formatDate(b.evaluatedAt) : "—"}</td>
                    <td className="px-4 py-2.5">
                      {sample ? (
                        <SampleTag />
                      ) : repro ? (
                        <button
                          type="button"
                          onClick={() => setOpen(isOpen ? null : b.name)}
                          aria-expanded={isOpen}
                          className="inline-flex items-center gap-2 text-xs text-soft hover:text-fg"
                        >
                          <ReproducibleBadge />
                          {summary?.[b.name] && (
                            <span className="text-emerald-300">
                              Re-run by {summary[b.name].reruns}, {summary[b.name].matching} matched
                              {summary[b.name].matching > 0 && `, ±${num(summary[b.name].maxDifference)}`}
                            </span>
                          )}
                          <span>{isOpen ? "Hide" : "How to reproduce"}</span>
                        </button>
                      ) : (
                        <span className="text-xs text-muted">Not published</span>
                      )}
                    </td>
                  </tr>
                  {isOpen && repro && !sample && (
                    <tr className="bg-surface">
                      <td colSpan={base ? 5 : 4} className="space-y-3 px-4 pb-4 pt-1">
                        <CodeBlock code={b.command!} />
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
                          {b.commit && (
                            <span>
                              Commit <span className="font-mono text-soft">{b.commit}</span>
                            </span>
                          )}
                          {b.evaluatedAt && <span>Run on {formatDate(b.evaluatedAt)}</span>}
                          {b.outputsUrl && (
                            <a href={b.outputsUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-hover hover:underline">
                              Raw outputs ↗
                            </a>
                          )}
                        </div>
                        {lab && <RerunForm model={model.id} benchmark={b} />}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {!sample && reproducible < benches.length && (
        <p className="text-xs text-muted">
          Scores marked “Not published” come from the model card without a runnable command, so treat them as unverified.
        </p>
      )}
      {!!lab?.reruns?.items.length && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-fg">Re-runs</h3>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {lab.reruns.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5 text-soft">
                <span className="min-w-0 wrap-anywhere">
                  {r.by ?? "A member"}
                  {r.byTeam && " (our team)"}: {r.benchmark} <span className="font-semibold tabular-nums text-fg">{num(r.score)}</span>{" "}
                  <span className="text-muted">
                    {r.matches ? "matches" : "doesn't match"} {num(r.publishedScore)}
                    {r.hardware && `, on ${r.hardware}`}
                  </span>
                </span>
                {r.outputsUrl && (
                  <a href={r.outputsUrl} target="_blank" rel="noreferrer nofollow ugc" className="text-xs text-brand-hover hover:underline">
                    Outputs ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {lab && benches.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-fg">Badge for your README</h3>
          <p className="mb-3 mt-1 text-sm text-muted">Shows the score and how many people outside our team reproduced it, and links here.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG badge at its natural size */}
          <img src={`/badge/${model.id}`} alt={`${model.name} on Gradient Garage`} height={20} className="mb-3 h-5" />
          <CodeBlock code={`[![${model.name} on Gradient Garage](${lab.siteUrl}/badge/${model.id})](${lab.siteUrl}${itemHref("model", model.id)}#evals)`} />
        </section>
      )}
    </div>
  );
}
