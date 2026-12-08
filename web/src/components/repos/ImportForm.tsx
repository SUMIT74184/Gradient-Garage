"use client";

import { useState, useTransition } from "react";
import { previewImport, startImport } from "@/app/(hub)/actions";
import { Field } from "@/components/admin/fields";
import { buttonClass, inputClass } from "@/components/admin/ui";
import { ProviderIcon, connectHref } from "@/components/repos/ConnectedAccounts";
import { ProviderPicker } from "@/components/repos/ProviderPicker";
import { BranchIcon, KindIcon, LockIcon } from "@/components/repos/ui";
import type { Connections, ImportPreview, ProviderAccount, ProviderRepo, RepoKind, Visibility } from "@/lib/repos-shared";
import { formatBytes, sourceHost } from "@/lib/repos-shared";

const KINDS: { id: RepoKind; label: string }[] = [
  { id: "model", label: "Model" },
  { id: "dataset", label: "Dataset" },
  { id: "code", label: "Code" },
];

/** How to make a read-only token, per server */
const TOKEN_HELP: Record<string, { href: string; text: string }> = {
  "github.com": {
    href: "https://github.com/settings/personal-access-tokens/new",
    text: "Fine-grained token: only this repository, Contents: Read-only, short expiry.",
  },
  "gitlab.com": { href: "https://gitlab.com/-/user_settings/personal_access_tokens", text: "Personal or project token with the read_repository scope." },
  "huggingface.co": { href: "https://huggingface.co/settings/tokens", text: "A Read token (or a fine-grained one for this repository)." },
};

type Access = { useConnection: boolean; token: string };

/** Pick from a connected account or paste an address; look it up; then name, kind, visibility and import. */
export function ImportForm({
  owner,
  initialUrl = "",
  connections,
  isOwner = false,
}: {
  owner: string;
  initialUrl?: string;
  connections: Connections;
  isOwner?: boolean;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [access, setAccess] = useState<Access>({ useConnection: false, token: "" });
  const [showAccess, setShowAccess] = useState(false);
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

  const host = sourceHost(url.trim());
  const account = connections.providers.find((p) => p.host === host && p.configured);
  const connected = account?.connection ? account : undefined;
  const help = host ? TOKEN_HELP[host] : undefined;

  function lookup(target = url.trim(), how: Access = access) {
    setLookupError(null);
    setError(null);
    startLookup(async () => {
      const res = await previewImport(target, how.token.trim() ? { token: how.token.trim() } : { useConnection: how.useConnection });
      if (!res.ok) {
        setPreview(null);
        const msg = res.fieldErrors?.url ?? res.fieldErrors?.token ?? res.error;
        setLookupError(msg);
        // Probably private: offer the ways in
        if (/private|token|connect/i.test(msg)) setShowAccess(true);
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

  function pick(repo: ProviderRepo, p: ProviderAccount) {
    const how = { useConnection: !!p.connection, token: "" };
    setUrl(repo.url);
    setAccess(how);
    setShowAccess(false);
    lookup(repo.url, how);
    document.getElementById("import-url")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const available = connections.providers;

  return (
    <div className="space-y-6">
      {available.length > 0 && <ProviderPicker providers={available} onPick={pick} isOwner={isOwner} />}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) lookup();
        }}
        className="space-y-3"
      >
        <Field
          label={available.length ? "Or paste a repository address" : "Repository address"}
          htmlFor="import-url"
          error={lookupError ?? undefined}
          help="GitHub, GitLab or Hugging Face, e.g. https://github.com/owner/name"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="import-url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setPreview(null);
                setAccess((a) => ({ ...a, useConnection: false }));
              }}
              placeholder="https://github.com/owner/name"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              autoFocus={!available.some((p) => p.connection)}
              maxLength={500}
              aria-invalid={!!lookupError}
              className={`${inputClass} font-mono`}
            />
            <button type="submit" disabled={looking || !url.trim()} className={`${buttonClass.secondary} shrink-0`}>
              {looking ? "Looking up…" : "Look up"}
            </button>
          </div>
        </Field>

        {!showAccess ? (
          <button type="button" onClick={() => setShowAccess(true)} className="text-xs text-brand-hover hover:underline">
            Private repository?
          </button>
        ) : (
          <fieldset className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <legend className="px-1 text-xs font-medium text-soft">Private repository</legend>
            {!connections.privateTokens ? (
              <p className="text-sm text-muted">Private repositories can&apos;t be imported on this site yet.</p>
            ) : (
              <>
                {connected ? (
                  <label className="flex items-start gap-2 text-sm text-soft">
                    <input
                      type="checkbox"
                      checked={access.useConnection && !access.token}
                      onChange={(e) => setAccess({ useConnection: e.target.checked, token: "" })}
                      className="mt-1 accent-[var(--color-brand)]"
                    />
                    <span>
                      Use my connected {connected.label} account (<span className="font-mono">{connected.connection?.login}</span>)
                    </span>
                  </label>
                ) : (
                  account && (
                    <p className="text-sm text-muted">
                      <a href={connectHref(account, `/new/import?url=${encodeURIComponent(url.trim())}`)} className="inline-flex items-center gap-1.5 text-brand-hover hover:underline">
                        <ProviderIcon provider={account.provider} className="size-3.5" />
                        Connect {account.label}
                      </a>{" "}
                      to import your private repositories without a token.
                    </p>
                  )
                )}
                <Field
                  label={connected ? "Or paste a read-only access token" : "Read-only access token"}
                  htmlFor="import-token"
                  help={
                    <>
                      Used only to copy this repository, stored encrypted and deleted when the import ends.{" "}
                      {help && (
                        <>
                          {help.text}{" "}
                          <a href={help.href} target="_blank" rel="noopener noreferrer" className="text-brand-hover hover:underline">
                            Create one ↗
                          </a>
                        </>
                      )}
                    </>
                  }
                >
                  <input
                    id="import-token"
                    type="password"
                    value={access.token}
                    onChange={(e) => {
                      setAccess({ useConnection: false, token: e.target.value });
                      setPreview(null);
                    }}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={500}
                    className={`${inputClass} max-w-md font-mono`}
                  />
                </Field>
                <button type="submit" disabled={looking || !url.trim() || (!access.token.trim() && !access.useConnection)} className={buttonClass.secondary}>
                  {looking ? "Looking up…" : "Look up with access"}
                </button>
              </>
            )}
          </fieldset>
        )}
      </form>

      {preview && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startImporting(async () => {
              const how = preview.auth === "token" ? { token: access.token.trim() } : { useConnection: preview.auth === "connection" };
              const res = await startImport({ url: preview.sourceUrl, name: name.trim(), kind, description, visibility, confirmRights: confirm, ...how });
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
              {preview.auth && (
                <span className="ms-auto text-xs text-muted">{preview.auth === "connection" ? "Read with your connected account" : "Read with your token"}</span>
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
            <div className="space-y-2">
              {preview.private && (
                <p className="rounded-lg border border-gold-300/30 bg-gold-300/10 px-3 py-2 text-sm text-gold-300">
                  This code is private on {preview.providerLabel}. Making it public here publishes it to everyone.
                </p>
              )}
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
            </div>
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
