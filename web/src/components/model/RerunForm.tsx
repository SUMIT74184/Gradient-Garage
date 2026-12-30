"use client";

import Link from "next/link";
import { useState } from "react";
import { useMember } from "@/components/MemberProvider";
import type { Benchmark } from "@/lib/types";

const field = "mt-1 w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60";

/** "I ran it too": sends a member's result for one score. It shows up after the team has checked it. */
export default function RerunForm({ model, benchmark: b }: { model: string; benchmark: Benchmark }) {
  const { user } = useMember();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  if (sent) return <p role="status" className="text-sm text-emerald-300">Thank you. Your result will show here once we&apos;ve checked it.</p>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm font-medium text-fg transition hover:border-brand/50">
        I ran this
      </button>
    );
  if (user === undefined) return <p className="text-sm text-muted">Checking your account…</p>;
  if (user === null)
    return (
      <p className="text-sm text-soft">
        <Link href={`/login?next=${encodeURIComponent(`/checkpoints/${model}#evals`)}`} className="text-brand-hover hover:underline">
          Sign in
        </Link>{" "}
        to send us your result, so each person counts once.
      </p>
    );

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const score = Number(text("score").replace(",", "."));
    if (!text("score") || !Number.isFinite(score)) return setError("Enter the score you got.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/lab/reproductions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, benchmark: b.name, score, hardware: text("hardware"), outputsUrl: text("outputsUrl") || null, notes: text("notes") }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error);
      setSent(true);
    } catch (err) {
      setError((err instanceof Error && err.message) || "That didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-xl space-y-3 rounded-xl border border-line-strong bg-ink/40 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-soft">
          Your score{b.unit && ` (${b.unit})`}
          <input name="score" inputMode="decimal" autoComplete="off" required className={field} />
        </label>
        <label className="text-sm text-soft">
          Hardware
          <input name="hardware" maxLength={200} placeholder="GPU or CPU model" className={field} />
        </label>
      </div>
      <label className="block text-sm text-soft">
        Link to your logs or outputs (optional)
        <input name="outputsUrl" type="url" maxLength={1000} placeholder="https://" className={field} />
      </label>
      <label className="block text-sm text-soft">
        Anything you changed (optional)
        <textarea name="notes" rows={2} maxLength={1000} className={field} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
          {busy ? "Sending…" : "Send result"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm text-muted hover:text-fg">
          Cancel
        </button>
      </div>
    </form>
  );
}
