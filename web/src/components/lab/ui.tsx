/** Presentational pieces shared by the Lab pages (no hooks: usable on server and client). */
import type { ReactNode } from "react";
import type { FindingKind, Run } from "@/lib/lab-types";

export function LabHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="max-w-3xl">
      <h1 className="display text-3xl text-fg md:text-4xl">{title}</h1>
      {children && <p className="mt-2 text-base leading-relaxed text-soft">{children}</p>}
    </header>
  );
}

export function Panel({ title, aside, children, className = "" }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {title && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-base font-semibold text-fg">{title}</h2>
          {aside && <span className="text-xs text-muted">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="text-base font-semibold text-fg">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-muted">{children}</div>}
    </div>
  );
}

/** Stands in for a page's data, so its heading shows the moment someone clicks. */
export const Loading = () => (
  <div className="animate-pulse space-y-4" aria-busy="true">
    <div className="h-24 rounded-xl bg-fg/5" />
    <div className="h-64 rounded-xl bg-fg/5" />
  </div>
);

/** Shown when the API can't be reached (or the site runs from static files). */
export const Offline = ({ what }: { what: string }) => (
  <Empty title={`${what} can't be loaded right now`}>The Lab&apos;s data comes from the site&apos;s API, which isn&apos;t answering. Try again in a minute.</Empty>
);

const FINDING: Record<FindingKind, { label: string; mark: string; className: string }> = {
  failed: { label: "Didn't work", mark: "✕", className: "border-red-400/30 bg-red-400/10 text-red-300" },
  worked: { label: "Worked", mark: "✓", className: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  note: { label: "Note", mark: "·", className: "border-line-strong bg-fg/5 text-soft" },
};

export function FindingTag({ kind }: { kind: FindingKind }) {
  const f = FINDING[kind];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-px text-[11px] font-medium ${f.className}`}>
      <span aria-hidden="true">{f.mark}</span>
      {f.label}
    </span>
  );
}

export function RunStatusPill({ run }: { run: Pick<Run, "status" | "silent"> }) {
  const [label, className] =
    run.status === "live"
      ? run.silent
        ? ["No signal", "border-gold-400/30 bg-gold-400/10 text-gold-300"]
        : ["Live", "border-brand/40 bg-brand/10 text-brand-hover"]
      : run.status === "scheduled"
        ? ["Starting soon", "border-line-strong bg-fg/5 text-soft"]
        : run.status === "finished"
          ? ["Finished", "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"]
          : run.status === "failed"
            ? ["Failed", "border-red-400/30 bg-red-400/10 text-red-300"]
            : ["Stopped", "border-line-strong bg-fg/5 text-muted"];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${className}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full bg-current ${label === "Live" ? "motion-safe:animate-pulse" : ""}`} />
      {label}
    </span>
  );
}

/** Loss at a glance; the run's page has the readable chart. */
export function Sparkline({ points, className = "" }: { points: [number, number][]; className?: string }) {
  if (points.length < 2) return <div className={className} />;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const d = points
    .map(([x, y], i) => `${i ? "L" : "M"}${(((x - x0) / (x1 - x0 || 1)) * 196 + 2).toFixed(1)} ${(46 - ((y - y0) / (y1 - y0 || 1)) * 44).toFixed(1)}`)
    .join("");
  return (
    <svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <path d={d} fill="none" stroke="#e76624" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
