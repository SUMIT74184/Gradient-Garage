"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cancelImport, getImport } from "@/app/(hub)/actions";
import { buttonClass } from "@/components/admin/ui";
import type { ImportJob } from "@/lib/repos-shared";
import { formatBytes, repoUrl } from "@/lib/repos-shared";

const STEPS = [
  { id: "queued", label: "Waiting to start" },
  { id: "preflight", label: "Checking the source" },
  { id: "fetching", label: "Copying history" },
  { id: "checking", label: "Checking files" },
  { id: "finishing", label: "Creating the repository" },
] as const;

function stepIndex(job: ImportJob) {
  if (job.status === "queued") return 0;
  const i = STEPS.findIndex((s) => s.id === job.phase);
  return i < 0 ? 1 : i;
}

/** Live status of one import: polls every 2 s while it runs, opens the repo when it's done. */
export function ImportProgress({ initial }: { initial: ImportJob }) {
  const router = useRouter();
  const [job, setJob] = useState(initial);
  const [pollError, setPollError] = useState(false);
  const [canceling, startCancel] = useTransition();
  const active = job.status === "queued" || job.status === "running";

  useEffect(() => {
    if (!active) return;
    let stop = false;
    const timer = setInterval(async () => {
      const res = await getImport(job.id);
      if (stop) return;
      if (res.ok) {
        setPollError(false);
        setJob(res.data);
      } else setPollError(true);
    }, 2000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [active, job.id]);

  // Straight to the repo, unless there's something to read first
  useEffect(() => {
    if (job.status === "done" && job.repo && job.warnings.length === 0) router.replace(repoUrl(job.repo.fullName));
  }, [job.status, job.repo, job.warnings.length, router]);

  const current = stepIndex(job);
  const pct = job.maxBytes ? Math.min(100, (job.bytesReceived / job.maxBytes) * 100) : 0;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        From{" "}
        <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-fg hover:underline">
          {job.sourceName}
        </a>{" "}
        ({job.providerLabel}) into <span className="font-mono text-fg">{job.name}</span>
      </p>

      {active && (
        <section aria-live="polite" className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={s.id} className={`flex items-center gap-3 text-sm ${i < current ? "text-muted" : i === current ? "text-fg" : "text-muted/60"}`}>
                <span
                  aria-hidden="true"
                  className={`grid size-5 place-items-center rounded-full border text-[10px] ${
                    i < current ? "border-brand/50 bg-brand/15 text-brand-hover" : i === current ? "animate-pulse border-brand text-brand-hover" : "border-line"
                  }`}
                >
                  {i < current ? "✓" : i + 1}
                </span>
                {s.label}
                {s.id === "fetching" && i === current && job.bytesReceived > 0 && (
                  <span className="font-mono text-xs text-muted">{formatBytes(job.bytesReceived)}</span>
                )}
              </li>
            ))}
          </ol>
          {job.phase === "fetching" && (
            <div className="h-1.5 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Size used of the import limit">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
          )}
          {pollError && <p className="text-xs text-gold-300">Lost contact with the server; still trying…</p>}
          <p className="text-xs text-muted">You can leave this page; the import keeps running.</p>
          <button
            type="button"
            disabled={canceling}
            onClick={() =>
              startCancel(async () => {
                const res = await cancelImport(job.id);
                if (res.ok) setJob(res.data);
              })
            }
            className={buttonClass.secondary}
          >
            {canceling ? "Canceling…" : "Cancel import"}
          </button>
        </section>
      )}

      {job.status === "done" && job.repo && (
        <section className="space-y-3 rounded-xl border border-brand/30 bg-brand/5 p-5">
          <p className="text-sm font-medium text-fg">Imported. {formatBytes(job.bytesReceived)} copied.</p>
          {job.warnings.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-gold-300">
              {job.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <Link href={repoUrl(job.repo.fullName)} className={buttonClass.primary}>
            Open {job.repo.fullName}
          </Link>
        </section>
      )}

      {job.status === "failed" && (
        <section role="alert" className="space-y-3 rounded-xl border border-red-400/30 bg-red-400/10 p-5">
          <p className="text-sm font-medium text-red-300">The import didn&apos;t work</p>
          <p className="text-sm text-soft">{job.error}</p>
          <Link href={`/new/import?url=${encodeURIComponent(job.sourceUrl)}`} className={buttonClass.secondary}>
            Try again
          </Link>
        </section>
      )}

      {job.status === "canceled" && (
        <section className="space-y-3 rounded-xl border border-line bg-surface p-5">
          <p className="text-sm text-soft">The import was canceled. Nothing was created.</p>
          <Link href="/new/import" className={buttonClass.secondary}>
            Start another import
          </Link>
        </section>
      )}
    </div>
  );
}
