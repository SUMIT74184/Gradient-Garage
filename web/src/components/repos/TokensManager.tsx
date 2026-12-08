"use client";

import { useState, useTransition } from "react";
import { createToken, revokeToken } from "@/app/(hub)/actions";
import { Field } from "@/components/admin/fields";
import { Card, buttonClass, formatWhen, inputClass } from "@/components/admin/ui";
import { CopyButton } from "@/components/repos/RepoControls";
import type { AccessToken } from "@/lib/repos-shared";

/** Personal access tokens for git over HTTPS (used as the password). */
export function TokensManager({ initial, hasUsername }: { initial: AccessToken[]; hasUsername: boolean }) {
  const [tokens, setTokens] = useState(initial);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "write">("write");
  const [days, setDays] = useState<string>("90");
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card title="Access tokens">
      <div className="space-y-5">
        <p className="text-sm text-muted">
          Git asks for a password when you clone a private repo or push. Use a token instead of your account password; any username works.
          {!hasUsername && " Choose a username above to create repositories."}
        </p>

        {fresh && (
          <div role="status" className="space-y-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3">
            <p className="text-sm text-emerald-200">Copy your new token now. You won&apos;t be able to see it again.</p>
            <div className="flex items-center gap-2 rounded-md border border-line bg-ink/70 py-1 pl-3 pr-1">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-fg">{fresh}</code>
              <CopyButton text={fresh} label="Copy token" />
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createToken({ name: name.trim(), scope, expiresInDays: days ? Number(days) : null });
              if (res.ok) {
                const { token, ...rest } = res.data;
                setFresh(token);
                setTokens((t) => [rest, ...t]);
                setName("");
                setError(null);
              } else setError(res.error);
            });
          }}
          className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
        >
          <Field label="Token name" htmlFor="tok-name">
            <input id="tok-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. laptop" maxLength={100} className={inputClass} />
          </Field>
          <Field label="Access" htmlFor="tok-scope">
            <select id="tok-scope" value={scope} onChange={(e) => setScope(e.target.value as "read" | "write")} className={inputClass}>
              <option value="write">Read &amp; push</option>
              <option value="read">Read only</option>
            </select>
          </Field>
          <Field label="Expires" htmlFor="tok-days">
            <select id="tok-days" value={days} onChange={(e) => setDays(e.target.value)} className={inputClass}>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="365">1 year</option>
              <option value="">Never</option>
            </select>
          </Field>
          <button type="submit" disabled={pending || !name.trim()} className={buttonClass.primary}>
            Create token
          </button>
        </form>
        {error && <p className="text-sm text-red-300">{error}</p>}

        {tokens.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-fg">{t.name}</span>{" "}
                  <span className="font-mono text-xs text-muted">{t.prefix}…</span>
                  <span className="ms-2 rounded-full border border-line px-1.5 py-px text-[10px] text-soft">{t.scope === "write" ? "read & push" : "read only"}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {t.lastUsedAt ? `Last used ${formatWhen(t.lastUsedAt)}` : "Never used"} · {t.expiresAt ? `expires ${formatWhen(t.expiresAt)}` : "no expiry"}
                  </span>
                </span>
                {armed === t.id ? (
                  <span className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const res = await revokeToken(t.id);
                          if (res.ok) setTokens((all) => all.filter((x) => x.id !== t.id));
                          else setError(res.error);
                          setArmed(null);
                        })
                      }
                      className="rounded-md border border-red-400/40 bg-red-400/15 px-2 py-1 text-xs font-medium text-red-200 hover:bg-red-400/25"
                    >
                      Confirm revoke
                    </button>
                    <button type="button" onClick={() => setArmed(null)} className="rounded-md px-2 py-1 text-xs text-muted hover:text-fg">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setArmed(t.id)} className="rounded-md px-2 py-1 text-xs text-red-300/80 hover:bg-red-400/10 hover:text-red-300">
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No tokens yet.</p>
        )}
      </div>
    </Card>
  );
}
