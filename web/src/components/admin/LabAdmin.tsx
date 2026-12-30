"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addBlindPairs, deleteRun, reviewRerun, setBlindPairActive, stopRun } from "@/app/admin/actions";
import { useAdminUser } from "@/components/admin/AdminUser";
import { buttonClass, Card, inputClass } from "@/components/admin/ui";
import { can } from "@/lib/auth-shared";
import { formatDate } from "@/lib/format";
import { num, withUnit } from "@/lib/labFormat";
import type { BlindPairRow, Rerun, RunSummary } from "@/lib/lab-types";

type Result = { ok: true } | { ok: false; error: string };

export default function LabAdmin({ pending, accepted, pairs, runs }: { pending: Rerun[]; accepted: Rerun[]; pairs: BlindPairRow[]; runs: RunSummary[] }) {
  const edit = can(useAdminUser(), "editor");
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [json, setJson] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  const act = (fn: () => Promise<Result>, done?: () => void) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (r.ok) done?.();
      else setError(r.error);
    });

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}

      <Card title={`Re-runs to check (${pending.length})`}>
        {pending.length ? (
          <ul className="divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3 first:pt-0 last:pb-0">
                <Details r={r} />
                {edit && (
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => act(() => reviewRerun(r.id, "accepted"))} className={buttonClass.primary}>
                      Accept
                    </button>
                    <button type="button" disabled={busy} onClick={() => act(() => reviewRerun(r.id, "rejected"))} className={buttonClass.secondary}>
                      Reject
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing is waiting. Results that members send from a checkpoint&apos;s Evals tab appear here first.</p>
        )}
      </Card>

      {accepted.length > 0 && (
        <Card title={`Accepted (${accepted.length})`}>
          <ul className="divide-y divide-line">
            {accepted.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3 first:pt-0 last:pb-0">
                <Details r={r} />
                {edit && (
                  <button type="button" disabled={busy} onClick={() => act(() => reviewRerun(r.id, "pending"))} className={buttonClass.ghost}>
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`Training runs (${runs.length})`}>
        <ul className="divide-y divide-line">
          {runs.map((r) => (
            <li key={r.slug} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
              <span className="min-w-0">
                <Link href={`/lab/live/${r.slug}`} className="text-fg hover:text-brand-hover">
                  {r.title}
                </Link>{" "}
                <span className="text-muted">
                  {r.silent ? "no signal" : r.status}
                  {r.finalScore !== null && `, ${withUnit(r.finalScore, r.metricUnit)}`}
                </span>
              </span>
              {edit && (
                <span className="flex gap-2">
                  {(r.status === "live" || r.status === "scheduled") && (
                    <button type="button" disabled={busy} onClick={() => act(() => stopRun(r.slug))} className={buttonClass.ghost}>
                      Mark as stopped
                    </button>
                  )}
                  {deleting === r.slug ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => act(() => deleteRun(r.slug), () => setDeleting(null))} className={buttonClass.danger}>
                        Delete run, notes and guesses
                      </button>
                      <button type="button" onClick={() => setDeleting(null)} className={buttonClass.ghost}>
                        Keep
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => setDeleting(r.slug)} className={buttonClass.ghost}>
                      Delete…
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card title={`Blind-test pairs (${pairs.filter((p) => p.active).length} in use)`}>
        <ul className="divide-y divide-line">
          {pairs.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm first:pt-0 ${p.active ? "" : "opacity-60"}`}>
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer text-fg">
                  {p.prompt} <span className="text-muted">{p.votes === 1 ? "1 vote" : `${p.votes} votes`}</span>
                </summary>
                <div className="mt-2 grid gap-4 text-soft sm:grid-cols-2">
                  <p className="whitespace-pre-line">
                    <span className="text-muted">{p.baseSlug}</span>
                    {"\n"}
                    {p.baseOutput}
                  </p>
                  <p className="whitespace-pre-line">
                    <span className="text-muted">{p.tunedSlug}</span>
                    {"\n"}
                    {p.tunedOutput}
                  </p>
                </div>
              </details>
              {edit && (
                <button type="button" disabled={busy} onClick={() => act(() => setBlindPairActive(p.id, !p.active))} className={buttonClass.ghost}>
                  {p.active ? "Take out" : "Put back"}
                </button>
              )}
            </li>
          ))}
        </ul>
        {edit && (
          <form
            className="mt-4 space-y-3 border-t border-line pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              act(() => addBlindPairs(json), () => setJson(""));
            }}
          >
            <label className="block text-sm text-soft">
              Add pairs as a JSON list with baseSlug, tunedSlug, question, prompt, baseOutput and tunedOutput
              <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={5} spellCheck={false} className={`${inputClass} mt-1.5 font-mono`} />
            </label>
            <button type="submit" disabled={busy || !json.trim()} className={buttonClass.secondary}>
              Add pairs
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}

function Details({ r }: { r: Rerun }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="text-fg">
        {r.modelName}, {r.benchmark}: <span className="font-semibold tabular-nums">{num(r.score)}</span>{" "}
        <span className={r.matches ? "text-emerald-300" : "text-red-300"}>
          {r.matches ? "matches" : "doesn't match"} {num(r.publishedScore)}
        </span>
      </p>
      <p className="mt-0.5 wrap-anywhere text-muted">
        {[r.by ?? "a member", r.byTeam && "our team, so it won't count as independent", r.hardware, formatDate(r.at)].filter(Boolean).join(", ")}
        {r.outputsUrl && (
          <>
            {" "}
            <a href={r.outputsUrl} target="_blank" rel="noreferrer nofollow" className="text-brand-hover hover:underline">
              outputs ↗
            </a>
          </>
        )}
      </p>
      {r.notes && <p className="mt-1 whitespace-pre-line wrap-anywhere text-soft">{r.notes}</p>}
    </div>
  );
}
