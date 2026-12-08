"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { chooseUsername } from "@/app/profile-actions";
import { USERNAME_RE } from "@/lib/profile-types";

/** Pick the handle used for /<username>. Chosen once (renames would break links and clone URLs). */
export default function UsernameForm({ current }: { current: string | null }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (current) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-5 text-sm">
        <span className="text-muted">Your profile lives at</span>
        <code className="rounded bg-fg/5 px-2 py-0.5 font-mono text-fg">/{current}</code>
        <Link href={`/${current}`} className="ms-auto rounded-full border border-line-strong px-4 py-1.5 text-fg hover:bg-fg/5">
          View profile →
        </Link>
      </div>
    );
  }

  const valid = USERNAME_RE.test(value);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return setError("Use 1–39 lowercase letters, digits or single hyphens; it can't start or end with a hyphen.");
    setError("");
    start(async () => {
      const res = await chooseUsername(value);
      if (!res.ok) setError(res.error === "signed-out" ? "You were signed out. Log in again." : res.error);
    });
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-surface p-5">
      <p className="text-sm text-soft">Choose a username to get a public profile that others can find, follow and browse.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="flex min-w-0 flex-1 items-center rounded-lg border border-line bg-surface-2 ps-3 text-sm focus-within:border-brand/60">
          <span className="text-muted">/</span>
          <span className="sr-only">Username</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
            maxLength={39}
            placeholder="your-name"
            autoComplete="username"
            className="min-w-0 flex-1 bg-transparent px-1 py-2 text-fg outline-none"
          />
        </label>
        <button type="submit" disabled={pending || !value} className="rounded-lg bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover disabled:opacity-50">
          {pending ? "Saving…" : "Claim username"}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">Lowercase letters, digits and hyphens. You can&apos;t change it later.</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    </form>
  );
}
