"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Panel } from "@/components/lab/ui";
import { itemHref } from "@/lib/itemRoutes";
import type { BlindNext, BlindReveal } from "@/lib/lab-types";

type Side = "left" | "right";

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data as T;
}

/** One pair at a time: read both, pick one, then see which was the fine-tune. */
export default function BlindTest({ names }: { names: Record<string, string> }) {
  const router = useRouter();
  const [state, setState] = useState<BlindNext | null>(null);
  const [reveal, setReveal] = useState<BlindReveal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const go = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const next = () =>
    go(async () => {
      const n = await post<BlindNext>("/api/lab/blind");
      setState(n);
      setReveal(null);
      if (!n.pair) router.refresh();
    });
  const vote = (choice: Side | "tie") => go(async () => setReveal(await post<BlindReveal>(`/api/lab/blind/${state!.pair!.id}`, { choice })));

  const problem = error && (
    <p role="alert" className="text-sm text-red-300">
      {error}
    </p>
  );

  if (!state)
    return (
      <Panel className="space-y-4 text-center">
        <p className="mx-auto max-w-lg leading-relaxed text-soft">
          You&apos;ll see two outputs for the same prompt, one from the base model and one from the fine-tune, in random order. Pick the better one, then find out which was which.
        </p>
        <button type="button" onClick={next} disabled={busy} className="rounded-lg bg-brand px-5 py-2.5 font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
          {busy ? "Loading…" : "Start"}
        </button>
        {problem}
      </Panel>
    );

  if (!state.pair)
    return (
      <Panel className="text-center">
        <p className="text-lg font-semibold text-fg">{state.total ? "That's all of them." : "There are no pairs to judge yet."}</p>
        {state.total > 0 && <p className="mt-1 text-sm text-soft">You judged {state.done} pairs. Thank you: your answers are in the results below.</p>}
      </Panel>
    );

  const { pair } = state;
  const correct = reveal && reveal.choice !== "tie" ? reveal.choice === "tuned" : null;
  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-fg">{pair.question}</h2>
        <span className="text-xs tabular-nums text-muted">
          {state.done + 1} of {state.total}
        </span>
      </div>
      <p className="whitespace-pre-wrap text-sm text-soft">{pair.prompt}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["left", "right"] as const).map((side) => {
          const tuned = reveal?.tunedSide === side;
          return (
            <div key={side} className={`flex min-w-0 flex-col rounded-xl border bg-ink/40 ${reveal && tuned ? "border-brand/60" : "border-line-strong"}`}>
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 text-sm">
                <span className="font-medium text-fg">{side === "left" ? "A" : "B"}</span>
                {reveal && <span className={tuned ? "font-medium text-brand-hover" : "text-muted"}>{tuned ? "Fine-tune" : "Base model"}</span>}
              </div>
              <p className="flex-1 whitespace-pre-line wrap-anywhere px-4 py-3 leading-7 text-soft">{pair[side]}</p>
              {!reveal && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => vote(side)}
                  className="m-3 mt-0 rounded-lg border border-line-strong bg-surface-2 py-2 text-sm font-medium text-fg transition hover:border-brand/50 disabled:opacity-50"
                >
                  {side === "left" ? "A is better" : "B is better"}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {problem}
      {reveal ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-soft">
            {correct === null ? "You couldn't tell them apart." : correct ? "You picked the fine-tune, " : "You picked the base model over "}
            {correct !== null && (
              <Link href={itemHref("model", reveal.tunedSlug)} className="text-brand-hover hover:underline">
                {names[reveal.tunedSlug] ?? reveal.tunedSlug}
              </Link>
            )}
            {correct !== null && "."}
          </p>
          <button type="button" onClick={next} disabled={busy} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
            {state.done + 1 < state.total ? "Next pair" : "Finish"}
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => vote("tie")} className="text-sm text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-50">
          I can&apos;t tell
        </button>
      )}
    </Panel>
  );
}
