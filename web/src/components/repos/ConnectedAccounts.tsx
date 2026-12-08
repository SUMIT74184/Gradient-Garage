"use client";

import { useState, useTransition } from "react";
import { disconnectAccount } from "@/app/(hub)/actions";
import { buttonClass } from "@/components/admin/ui";
import { GitHubIcon } from "@/components/Navbar";
import type { Connections, ProviderAccount } from "@/lib/repos-shared";

export function GitLabIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="m23.6 9.6-.03-.09L20.3.98a.85.85 0 0 0-1.62.06l-2.2 6.75H7.52L5.32 1.04A.85.85 0 0 0 3.7.98L.43 9.5l-.03.09a6.06 6.06 0 0 0 2 7l.01.01.03.02 4.98 3.73 2.47 1.87 1.5 1.13a1 1 0 0 0 1.22 0l1.5-1.13 2.47-1.87 5.01-3.75.01-.01a6.06 6.06 0 0 0 2-7Z" />
    </svg>
  );
}

export function ProviderIcon({ provider, className = "size-4" }: { provider: string; className?: string }) {
  return provider === "github" ? <GitHubIcon className={className} /> : <GitLabIcon className={className} />;
}

export function connectHref(p: Pick<ProviderAccount, "provider" | "host">, next: string) {
  const q = new URLSearchParams({ next });
  if (p.host !== "github.com" && p.host !== "gitlab.com") q.set("host", p.host);
  return `/connect/${p.provider}?${q}`;
}

/** Account page: connect / disconnect GitHub and GitLab (read-only, for importing repositories). */
export const providerName = (p: Pick<ProviderAccount, "provider">) => (p.provider === "github" ? "GitHub" : "GitLab");

/** Shown to the site owner while a provider isn't registered yet: the one-time setup, like Vercel or Slack did for theirs. */
export function OwnerSetup({ providers, keyMissing }: { providers: ProviderAccount[]; keyMissing: boolean }) {
  const todo = providers.filter((p) => !p.configured && (p.host === "github.com" || p.host === "gitlab.com"));
  if (!todo.length && !keyMissing) return null;
  return (
    <details className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm" open>
      <summary className="cursor-pointer font-medium text-amber-200">Site owner: finish setting up “Connect” (one time, about 5 minutes)</summary>
      <div className="mt-3 space-y-4 text-muted">
        <p>
          Members can only connect once this site is registered with each provider. Only you see this notice. After you add the values to{" "}
          <code className="font-mono text-soft">api/.env</code>, restart the API and the buttons turn on for everyone.
        </p>
        {keyMissing && (
          <p>
            First set <code className="font-mono text-soft">IMPORT_SECRET_KEY</code> (32 random bytes, base64): it encrypts members&apos; tokens.
          </p>
        )}
        {todo.map((p) => (
          <div key={p.host} className="space-y-1.5">
            <p className="flex items-center gap-2 font-medium text-fg">
              <ProviderIcon provider={p.provider} /> {providerName(p)}
            </p>
            {p.provider === "github" ? (
              <ol className="list-decimal space-y-1 ps-5">
                <li>
                  Open{" "}
                  <a href="https://github.com/settings/apps/new" target="_blank" rel="noopener noreferrer" className="text-brand-hover hover:underline">
                    GitHub → Settings → Developer settings → GitHub Apps → New GitHub App ↗
                  </a>
                </li>
                <li>
                  Callback URL: <code className="select-all font-mono text-soft">{p.callbackUrl}</code>. Untick “Webhook → Active”.
                </li>
                <li>
                  Tick “Request user authorization (OAuth) during installation” (one-step connect, like Vercel). Keep “Expire user authorization
                  tokens” ticked.
                </li>
                <li>Repository permissions: Contents → Read-only, Metadata → Read-only. Nothing else.</li>
                <li>“Where can this GitHub App be installed?” → Any account.</li>
                <li>Create it, then “Generate a new client secret”.</li>
                <li>
                  Add to <code className="font-mono text-soft">api/.env</code>:{" "}
                  <code className="font-mono text-soft">GITHUB_APP_CLIENT_ID</code>, <code className="font-mono text-soft">GITHUB_APP_CLIENT_SECRET</code>,{" "}
                  <code className="font-mono text-soft">GITHUB_APP_SLUG</code> (the name in the app&apos;s URL).
                </li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-1 ps-5">
                <li>
                  Open{" "}
                  <a href="https://gitlab.com/-/user_settings/applications" target="_blank" rel="noopener noreferrer" className="text-brand-hover hover:underline">
                    GitLab → Preferences → Applications ↗
                  </a>
                </li>
                <li>
                  Redirect URI: <code className="select-all font-mono text-soft">{p.callbackUrl}</code>. Keep “Confidential” ticked.
                </li>
                <li>
                  Scopes: <code className="font-mono text-soft">read_api</code> and <code className="font-mono text-soft">read_repository</code> only.
                </li>
                <li>
                  Add to <code className="font-mono text-soft">api/.env</code>: <code className="font-mono text-soft">GITLAB_CLIENT_ID</code> (Application ID),{" "}
                  <code className="font-mono text-soft">GITLAB_CLIENT_SECRET</code>.
                </li>
              </ol>
            )}
          </div>
        ))}
        <p className="text-xs">Full notes, including self-hosted GitLab: docs/import-plan.md §11.</p>
      </div>
    </details>
  );
}

export function ConnectedAccounts({ data, verified, isOwner = false }: { data: Connections; verified: boolean; isOwner?: boolean }) {
  const [providers, setProviders] = useState(data.providers);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      {isOwner && <OwnerSetup providers={providers} keyMissing={!data.enabled} />}
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {providers.map((p) => (
          <li key={p.host} className="flex flex-wrap items-center gap-3 p-4">
            <ProviderIcon provider={p.provider} className="size-5 text-fg" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-fg">{p.label}</p>
              <p className="text-xs text-muted">
                {p.connection ? (
                  <>
                    Connected as <span className="font-mono text-soft">{p.connection.login}</span> · read-only
                  </>
                ) : p.configured ? (
                  "Not connected"
                ) : (
                  "Not set up on this site yet"
                )}
              </p>
            </div>
            {p.connection ? (
              <div className="flex flex-wrap gap-2">
                {p.provider === "github" && p.configured && (
                  <a href={connectHref(p, "/account")} className={buttonClass.ghost}>
                    Choose repositories
                  </a>
                )}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    setBusy(p.host);
                    start(async () => {
                      const res = await disconnectAccount(p.provider, p.host);
                      setBusy(null);
                      if (res.ok) setProviders((list) => list.map((x) => (x.host === p.host ? { ...x, connection: null } : x)));
                      else setError(res.error);
                    });
                  }}
                  className={buttonClass.secondary}
                >
                  {busy === p.host ? "Disconnecting…" : "Disconnect"}
                </button>
              </div>
            ) : !p.configured ? (
              <button type="button" disabled title="The site owner hasn't set this up yet" className={`${buttonClass.secondary} cursor-not-allowed opacity-50`}>
                <ProviderIcon provider={p.provider} />
                Connect {providerName(p)}
              </button>
            ) : verified ? (
              <a href={connectHref(p, "/account")} className={buttonClass.secondary}>
                <ProviderIcon provider={p.provider} />
                Connect {providerName(p)}
              </a>
            ) : (
              <span className="text-xs text-muted">Confirm your email to connect</span>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <p className="text-xs text-muted">
        Used only to list and import your repositories. We ask for read access only, and disconnecting also revokes it at the provider.
      </p>
    </div>
  );
}
