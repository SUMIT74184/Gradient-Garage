"use client";

import { useState, useTransition } from "react";
import { previewImport, startImport } from "@/app/(hub)/actions";
import { Field } from "@/components/admin/fields";
import { buttonClass, inputClass } from "@/components/admin/ui";
import { BranchIcon, KindIcon, LockIcon } from "@/components/repos/ui";
import type { ImportPreview, RepoKind, Visibility } from "@/lib/repos-shared";
import { formatBytes } from "@/lib/repos-shared";

const KINDS: { id: RepoKind; label: string }[] = [
  { id: "model", label: "Model" },
  { id: "dataset", label: "Dataset" },
  { id: "code", label: "Code" },
];

/** Step 1: paste an address and look it up. Step 2: name, kind, visibility, then start the import. */
export function ImportForm({ owner, initialUrl = "" }: { owner: string; initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<RepoKind>("code");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<{ text: string; fields?: Record<string, string> } | null>(null);
  const [looking, startLookup] = useTransition();
  const [importing, startImporting] = useTransition();

  function lookup() {
    setLookupError(null);
    setError(null);
    startLookup(async () => {
      const res = await previewImport(url.trim());
      if (!res.ok) {
        setPreview(null);
        setLookupError(res.fieldErrors?.url ?? res.error);
        return;
      }
      const p = res.data;
      setPreview(p);
      setName(p.name);
      setKind(p.kind);
      setDescription(p.description);
      setVisibility(p.private ? "private" : "public");
      setConfirm(false);
    });
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) lookup();
        }}
        className="space-y-2"
      >
        <Field
          label="Repository address"
          htmlFor="import-url"
          error={lookupError ?? undefined}
          help="Public repositories on GitHub, GitLab or Hugging Face, e.g. https://github.com/owner/name. Private repositories are coming soon."
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="import-url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setPreview(null);
              }}
              placeholder="https://github.com/owner/name"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              maxLength={500}
              aria-invalid={!!lookupError}
              className={`${inputClass} font-mono`}
            />
            <button type="submit" disabled={looking || !url.trim()} className={`${buttonClass.secondary} shrink-0`}>
              {looking ? "Looking up…" : "Look up"}
            </button>
          </div>
        </Field>
      </form>

      {preview && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startImporting(async () => {
              const res = await startImport({ url: preview.sourceUrl, name: name.trim(), kind, description, visibility, confirmRights: confirm });
              if (res && !res.ok) setError({ text: res.error, fields: res.fieldErrors });
            });
          }}
          className="space-y-6"
        >
          <section aria-label="Source" className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-soft">{preview.providerLabel}</span>
              <a href={preview.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-mono text-fg hover:underline">
                {preview.sourceName}
              </a>
              {preview.private && (
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  <LockIcon className="size-3.5" /> private
                </span>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-4">
              <div>
                <dt className="sr-only">Size</dt>
                <dd>{preview.sizeBytes ? `≈ ${formatBytes(preview.sizeBytes)}` : "Size checked while copying"}</dd>
              </div>
              <div>
                <dt className="sr-only">Branches</dt>
                <dd className="inline-flex items-center gap-1">
                  <BranchIcon className="size-3.5" /> {preview.branches} {preview.branches === 1 ? "branch" : "branches"}
                </dd>
              </div>
              <div>
                <dt className="sr-only">Tags</dt>
                <dd>
                  {preview.tags} {preview.tags === 1 ? "tag" : "tags"}
                </dd>
              </div>
              {preview.defaultBranch && (
                <div>
                  <dt className="sr-only">Default branch</dt>
                  <dd className="font-mono">{preview.defaultBranch}</dd>
                </div>
              )}
            </dl>
            {preview.empty && <p className="mt-2 text-xs text-gold-300">This repository is empty; you&apos;ll get an empty repo.</p>}
            <p className="mt-2 text-xs text-muted">
              Branches, tags and their full history are copied (up to {preview.maxMb} MB). Issues, pull requests and wikis are not.
            </p>
          </section>

          <fieldset>
            <legend className="mb-2 text-xs font-medium text-soft">What is it?</legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <label
                  key={k.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg transition hover:border-line-strong has-[:checked]:border-brand/60 has-[:checked]:bg-brand/5"
                >
                  <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="sr-only" />
                  <KindIcon kind={k.id} className="size-4 text-brand-hover" />
                  {k.label}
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

          {visibility === "public" && (
            <label className="flex items-start gap-2 text-sm text-soft">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
                aria-invalid={!!error?.fields?.confirmRights}
                className="mt-1 accent-[var(--color-brand)]"
              />
              <span>
                I have the right to publish this code here (it&apos;s mine, or its licence allows it). The repo will show where it was imported
                from.
                {error?.fields?.confirmRights && <span className="block text-xs text-red-300">{error.fields.confirmRights}</span>}
              </span>
            </label>
          )}

          {error && !error.fields?.name && !error.fields?.confirmRights && (
            <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">
              {error.text}
            </p>
          )}

          <button
            type="submit"
            disabled={importing || !name.trim() || (visibility === "public" && !confirm)}
            className={buttonClass.primary}
          >
            {importing ? "Starting…" : "Import repository"}
          </button>
        </form>
      )}
    </div>
  );
}
