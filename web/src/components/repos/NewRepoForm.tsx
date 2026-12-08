"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createRepo, setUsername } from "@/app/(hub)/actions";
import { Field } from "@/components/admin/fields";
import { Card, buttonClass, inputClass } from "@/components/admin/ui";
import { KindIcon } from "@/components/repos/ui";
import type { RepoKind, Visibility } from "@/lib/repos-shared";

const KINDS: { id: RepoKind; label: string; hint: string }[] = [
  { id: "model", label: "Model", hint: "Training code, configs and model card" },
  { id: "dataset", label: "Dataset", hint: "Data files, loaders and a data card" },
  { id: "code", label: "Code", hint: "A library, app or anything else" },
];

/** Pick a username (once), shown before the first repo. */
export function UsernameForm({ suggestion, onDone }: { suggestion: string; onDone?: (u: string) => void }) {
  const router = useRouter();
  const [value, setValue] = useState(suggestion);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await setUsername(value);
          if (res.ok) {
            setError(null);
            onDone?.(res.data.username ?? value);
            router.refresh();
          } else setError(res.fieldErrors?.username ?? res.error);
        });
      }}
      className="space-y-3"
    >
      <Field label="Username" htmlFor="username" error={error ?? undefined} help="Your repos live at /username/repo. Lowercase letters, digits and hyphens.">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-muted">/</span>
          <input
            id="username"
            value={value}
            onChange={(e) => setValue(e.target.value.toLowerCase())}
            maxLength={39}
            autoComplete="username"
            aria-invalid={!!error}
            className={`${inputClass} max-w-xs font-mono`}
          />
        </div>
      </Field>
      <button type="submit" disabled={pending || !value.trim()} className={buttonClass.primary}>
        {pending ? "Saving…" : "Save username"}
      </button>
    </form>
  );
}

export function NewRepoForm({ username, suggestion }: { username: string | null; suggestion: string }) {
  const [owner, setOwner] = useState(username);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<RepoKind>("model");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [readme, setReadme] = useState(true);
  const [error, setError] = useState<{ text: string; fields?: Record<string, string> } | null>(null);
  const [pending, start] = useTransition();

  if (!owner) {
    return (
      <Card title="First, choose a username">
        <UsernameForm suggestion={suggestion} onDone={setOwner} />
      </Card>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createRepo({ name: name.trim(), kind, description, visibility, readme });
          if (res && !res.ok) setError({ text: res.error, fields: res.fieldErrors });
        });
      }}
      className="space-y-6"
    >
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-soft">What is it?</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {KINDS.map((k) => (
            <label
              key={k.id}
              className="flex cursor-pointer flex-col gap-1 rounded-xl border border-line bg-surface p-4 transition hover:border-line-strong has-[:checked]:border-brand/60 has-[:checked]:bg-brand/5"
            >
              <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="sr-only" />
              <span className="flex items-center gap-2 text-sm font-medium text-fg">
                <KindIcon kind={k.id} className="size-4 text-brand-hover" />
                {k.label}
              </span>
              <span className="text-xs text-muted">{k.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Repository name" htmlFor="repo-name" error={error?.fields?.name}>
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-muted">{owner} /</span>
          <input
            id="repo-name"
            value={name}
            onChange={(e) => setName(e.target.value.replace(/\s+/g, "-"))}
            placeholder="my-awesome-model"
            autoFocus
            maxLength={100}
            aria-invalid={!!error?.fields?.name}
            className={`${inputClass} max-w-sm font-mono`}
          />
        </div>
      </Field>

      <Field label="Description (optional)" htmlFor="repo-desc">
        <input id="repo-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} className={inputClass} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs font-medium text-soft">Visibility</legend>
        {(["public", "private"] as const).map((v) => (
          <label key={v} className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 has-[:checked]:border-brand/50 has-[:checked]:bg-brand/5">
            <input type="radio" name="visibility" checked={visibility === v} onChange={() => setVisibility(v)} className="mt-1 accent-[var(--color-brand)]" />
            <span>
              <span className="block text-sm font-medium capitalize text-fg">{v}</span>
              <span className="block text-xs text-muted">
                {v === "public" ? "Anyone can see and clone it. It shows up in Explore." : "Only you can see it (and site moderators)."}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <label className="flex items-center gap-2 text-sm text-soft">
        <input type="checkbox" checked={readme} onChange={(e) => setReadme(e.target.checked)} className="accent-[var(--color-brand)]" />
        Start with a README
      </label>

      {error && !error.fields?.name && (
        <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">
          {error.text}
        </p>
      )}

      <button type="submit" disabled={pending || !name.trim()} className={buttonClass.primary}>
        {pending ? "Creating…" : "Create repository"}
      </button>
    </form>
  );
}
