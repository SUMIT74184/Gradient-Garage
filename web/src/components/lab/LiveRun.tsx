"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FindingTag, Panel, RunStatusPill } from "@/components/lab/ui";
import LineChart, { type Series } from "@/components/model/LineChart";
import { FactList } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { itemHref } from "@/lib/itemRoutes";
import { metricLabel, runTime, withUnit } from "@/lib/labFormat";
import type { Guesses, RunDetail, RunPoint } from "@/lib/lab-types";

const POLL_LIVE = 3000;
const POLL_SCHEDULED = 15_000;

/** Loss-like metrics share one chart; anything on another scale gets its own (never two y-axes). */
function charts(points: RunPoint[]) {
  const loss = new Map<string, [number, number][]>();
  const other = new Map<string, [number, number][]>();
  for (const p of points)
    for (const [k, v] of Object.entries(p.metrics)) {
      const group = /loss/i.test(k) ? loss : other;
      if (!group.has(k)) group.set(k, []);
      group.get(k)!.push([p.step, v]);
    }
  const out: { title: string; series: Series[] }[] = [];
  // Training loss first, so it keeps the same colour on every run
  const order = (k: string) => (/train/i.test(k) || /^loss$/i.test(k) ? 0 : 1);
  const byName = [...loss].sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b));
  if (loss.size) out.push({ title: "Loss", series: byName.map(([k, pts]) => ({ label: metricLabel(k), points: pts })) });
  for (const [k, pts] of other) out.push({ title: metricLabel(k), series: [{ label: metricLabel(k), points: pts }] });
  return out;
}

function loadSeries(points: RunPoint[]): Series[] {
  const by = new Map<string, [number, number][]>();
  const add = (k: string, step: number, v: number) => (by.get(k) ?? by.set(k, []).get(k)!).push([step, v]);
  for (const p of points) {
    p.system?.gpu?.forEach((v, i, all) => add(all.length > 1 ? `GPU ${i}` : "GPU", p.step, v));
    if (p.system?.cpu !== undefined) add("CPU", p.step, p.system.cpu);
  }
  return [...by].map(([label, pts]) => ({ label, points: pts }));
}

function left(run: RunDetail) {
  if (run.status !== "live" || !run.totalSteps || !run.lastStep || !run.startedAt || !run.lastSeenAt) return null;
  const seconds = ((Date.parse(run.lastSeenAt) - Date.parse(run.startedAt)) / 1000) * (run.totalSteps / run.lastStep - 1);
  if (seconds < 90) return "about a minute left";
  return seconds < 5400 ? `about ${Math.round(seconds / 60)} min left` : `about ${(seconds / 3600).toFixed(1)} h left`;
}

export default function LiveRun({ initial, modelName }: { initial: RunDetail; modelName: string | null }) {
  const [run, setRun] = useState(initial);
  const [offline, setOffline] = useState(false);
  const lastId = useRef(initial.points.at(-1)?.id ?? 0);
  const active = run.status === "live" || run.status === "scheduled";
  const wait = run.status === "scheduled" ? POLL_SCHEDULED : POLL_LIVE;

  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      // A hidden tab waits; it catches up in one request when it's shown again
      if (!document.hidden) {
        try {
          const res = await fetch(`/api/lab/runs/${encodeURIComponent(run.slug)}?after=${lastId.current}`, { cache: "no-store" });
          if (!res.ok) throw new Error();
          const next = (await res.json()) as RunDetail & { gone?: boolean };
          if (stop) return;
          setOffline(false);
          if (next.gone) return;
          lastId.current = next.points.at(-1)?.id ?? lastId.current;
          setRun((prev) => ({ ...next, points: next.points.length ? [...prev.points, ...next.points] : prev.points }));
        } catch {
          if (!stop) setOffline(true);
        }
      }
      if (!stop) timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, wait);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [active, wait, run.slug]);

  const plots = useMemo(() => charts(run.points), [run.points]);
  const load = useMemo(() => loadSeries(run.points), [run.points]);
  const share = run.totalSteps ? Math.min(1, run.lastStep / run.totalSteps) : null;
  const eta = left(run);

  return (
    <article className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="display min-w-0 wrap-anywhere text-2xl text-fg md:text-3xl">{run.title}</h1>
          <RunStatusPill run={run} />
        </div>
        {run.description && <p className="max-w-3xl leading-relaxed text-soft">{run.description}</p>}
        {offline && (
          <p role="status" className="text-sm text-gold-300">
            Lost the connection. Trying again…
          </p>
        )}
        {run.silent && <p className="text-sm text-muted">The script hasn&apos;t reported for over ten minutes. It may have stopped.</p>}
      </header>

      {!active && run.lastStep > 0 && (
        <p className="text-sm tabular-nums text-soft">
          {run.lastStep.toLocaleString("en-US")} {run.totalSteps && run.lastStep < run.totalSteps ? `of ${run.totalSteps.toLocaleString("en-US")} ` : ""}steps in {runTime(run)}
        </p>
      )}
      {active && share !== null && (
        <div>
          <div className="flex flex-wrap justify-between gap-x-4 text-sm text-soft">
            <span className="tabular-nums">
              Step {run.lastStep.toLocaleString("en-US")} of {run.totalSteps!.toLocaleString("en-US")}
            </span>
            <span className="text-muted">{eta}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fg/8" aria-hidden="true">
            <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${share * 100}%` }} />
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {plots.length ? (
            plots.map((c) => (
              <Panel key={c.title}>
                <LineChart title={c.title} series={c.series} xLabel="step" />
              </Panel>
            ))
          ) : (
            <Panel>
              <p className="py-8 text-center text-sm text-muted">{run.status === "scheduled" ? "The curves appear here when training starts." : "No points logged yet."}</p>
            </Panel>
          )}
          {load.length > 0 && (
            <Panel>
              <LineChart title={load.length === 1 ? `${load[0].label} use, %` : "Machine use, %"} series={load} xLabel="step" />
              <p className="mt-2 text-xs text-muted">
                {load.some((s) => s.label === "CPU") && "CPU use is for the whole machine, averaged over a minute, so other programs count too. "}
                {!load.some((s) => s.label.startsWith("GPU")) && "No GPU use was reported."}
              </p>
            </Panel>
          )}
          <Panel title="Notes" aside={run.notes.length ? undefined : "None yet"}>
            {run.notes.length > 0 && (
              <ol className="space-y-4">
                {run.notes.map((n) => (
                  <li key={n.id} className="flex flex-col items-start gap-1.5 sm:flex-row sm:gap-3">
                    <span className="sm:w-28 sm:shrink-0">
                      <FindingTag kind={n.kind} />
                    </span>
                    <div className="min-w-0">
                      <p className="wrap-anywhere text-sm leading-relaxed text-soft">{n.text}</p>
                      {n.step !== null && <p className="mt-0.5 text-xs tabular-nums text-muted">step {n.step.toLocaleString("en-US")}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="min-w-0 space-y-6">
          <Panel title={run.finalScore !== null ? "Final score" : "Guess the final score"}>
            {run.finalScore !== null && (
              <p className="mb-3">
                <span className="text-3xl font-semibold tabular-nums text-fg">{withUnit(run.finalScore, run.metricUnit)}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {run.metricName}, {run.lowerIsBetter ? "lower" : "higher"} is better
                </span>
              </p>
            )}
            <Guess run={run} onChange={(guesses) => setRun((r) => ({ ...r, guesses }))} />
          </Panel>
          <Panel title="Setup">
            {run.hardware && <p className="mb-4 text-sm text-soft">{run.hardware}</p>}
            <FactList
              facts={[
                ["Started", run.startedAt ? formatDate(run.startedAt) : undefined],
                ["Time", run.startedAt ? runTime(run) : undefined],
                ...Object.entries(run.config).map(([k, v]) => [metricLabel(k), typeof v === "number" ? num2(v) : String(v)] as [string, string]),
              ]}
            />
            {run.modelSlug && modelName && (
              <Link href={itemHref("model", run.modelSlug)} className="mt-4 inline-block text-sm text-brand-hover hover:underline">
                {modelName} →
              </Link>
            )}
          </Panel>
        </aside>
      </div>
    </article>
  );
}

/** Config values keep their exact digits (a learning rate of 0.0003 must not become 0). */
const num2 = (v: number) => (Number.isInteger(v) && Math.abs(v) >= 1000 ? v.toLocaleString("en-US") : String(v));

function Guess({ run, onChange }: { run: RunDetail; onChange: (g: Guesses) => void }) {
  const g = run.guesses;
  const [value, setValue] = useState(g.mine !== null ? String(g.mine) : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!run.guessesOpen) {
    if (!g.count) return <p className="text-sm text-muted">{run.finalScore !== null ? "Nobody guessed this one." : "Guessing has closed for this run."}</p>;
    return (
      <div className="space-y-3 text-sm text-soft">
        <p>
          {g.count} {g.count === 1 ? "guess" : "guesses"}
          {g.median !== null && <>, median {withUnit(g.median, run.metricUnit)}</>}.
          {g.mine !== null && (
            <>
              {" "}
              You said {withUnit(g.mine, run.metricUnit)}
              {g.myRank !== null && <> and came {g.myRank === 1 ? "closest" : `${g.myRank} of ${g.count}`}</>}.
            </>
          )}
        </p>
        {g.closest.length > 0 && (
          <ol className="divide-y divide-line border-t border-line">
            {g.closest.map((c, i) => (
              <li key={i} className={`flex justify-between gap-3 py-1.5 ${c.mine ? "font-semibold text-fg" : ""}`}>
                <span className="truncate">
                  {i + 1}. {c.mine ? "You" : (c.name ?? "A visitor")}
                </span>
                <span className="tabular-nums">{withUnit(c.value, run.metricUnit)}</span>
              </li>
            ))}
          </ol>
        )}
        {run.finalScore === null && <p className="text-xs text-muted">Guessing closed halfway through. The result appears here when the run ends.</p>}
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(",", "."));
    if (!value.trim() || !Number.isFinite(n)) return setMessage({ ok: false, text: "Enter a number." });
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/lab/runs/${encodeURIComponent(run.slug)}/guess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: n }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "That didn't save. Try again.");
      onChange(body as Guesses);
      setMessage({ ok: true, text: "Saved." });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error && err.message ? err.message : "That didn't save. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label htmlFor="guess" className="block text-sm text-soft">
        {run.metricName}
        {run.metricUnit && ` (${run.metricUnit})`}, {run.lowerIsBetter ? "lower" : "higher"} is better
      </label>
      <div className="flex gap-2">
        <input
          id="guess"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-line bg-ink/60 px-3 py-2 tabular-nums text-fg outline-none focus:border-brand/60"
        />
        <button type="submit" disabled={busy} className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
          {g.mine === null ? "Guess" : "Change"}
        </button>
      </div>
      <p role="status" className={`text-xs ${message ? (message.ok ? "text-emerald-300" : "text-red-300") : "text-muted"}`}>
        {message?.text ??
          `${g.count ? `${g.count} ${g.count === 1 ? "guess" : "guesses"} so far. ` : ""}Open until half the steps are done. Others' guesses stay hidden until then.`}
      </p>
    </form>
  );
}
