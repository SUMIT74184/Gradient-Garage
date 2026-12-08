"use client";

import { useState, useTransition } from "react";
import { deleteRepo, updateRepo } from "@/app/(hub)/actions";
import { Field } from "@/components/admin/fields";
import { Card, buttonClass, inputClass } from "@/components/admin/ui";
import { KIND_LABEL, type RepoDetail, type RepoKind, type Visibility } from "@/lib/repos-shared";

export function RepoSettings({ repo, saved }: { repo: RepoDetail; saved: boolean }) {
  const owner = repo.owner.username;
  const [name, setName] = useState(repo.name);
  const [description, setDescription] = useState(repo.description);
  const [kind, setKind] = useState<RepoKind>(repo.kind);
  const [branch, setBranch] = useState(repo.defaultBranch);
  const [visibility, setVisibility] = useState<Visibility>(repo.visibility);
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; where: string; fields?: Record<string, string> } | null>(
    saved ? { ok: true, text: "Saved.", where: "general" } : null,
  );
  const [pending, start] = useTransition();
  const canWrite = !!repo.viewer?.canWrite;

  const save = (where: string, patch: Parameters<typeof updateRepo>[2]) =>
    start(async () => {
      const res = await updateRepo(owner, repo.name, patch);
      setMsg(res.ok ? { ok: true, text: "Saved.", where } : { ok: false, text: res.error, where, fields: res.fieldErrors });
    });
  const note = (where: string) =>
    msg?.where === where ? <p className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p> : null;
  const fieldErr = (k: string) => (msg?.where && !msg.ok ? msg.fields?.[k] : undefined);

  return (
    <div className="max-w-3xl space-y-6">
      {canWrite && (
        <>
          <Card title="General">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save("general", { name, description, kind, defaultBranch: branch });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Repository name" htmlFor="rs-name" error={fieldErr("name")} help="Renaming changes the URL and clone address.">
                  <input id="rs-name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} font-mono`} />
                </Field>
                <Field label="Kind" htmlFor="rs-kind">
                  <select id="rs-kind" value={kind} onChange={(e) => setKind(e.target.value as RepoKind)} className={inputClass}>
                    {(Object.keys(KIND_LABEL) as RepoKind[]).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Description" htmlFor="rs-desc" wide>
                  <textarea id="rs-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
                </Field>
                <Field label="Default branch" htmlFor="rs-branch" error={fieldErr("defaultBranch")} help="Shown first, and what clones check out.">
                  <select id="rs-branch" value={branch} onChange={(e) => setBranch(e.target.value)} className={`${inputClass} font-mono`} disabled={!repo.branches.length}>
                    {(repo.branches.length ? repo.branches : [repo.defaultBranch]).map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={pending} className={buttonClass.primary}>
                  Save
                </button>
                {note("general")}
              </div>
            </form>
          </Card>

          <Card title="Visibility">
            <div className="space-y-3">
              {(["public", "private"] as const).map((v) => (
                <label key={v} className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 has-[:checked]:border-brand/50 has-[:checked]:bg-brand/5">
                  <input type="radio" name="vis" checked={visibility === v} onChange={() => setVisibility(v)} className="mt-1 accent-[var(--color-brand)]" />
                  <span>
                    <span className="block text-sm font-medium capitalize text-fg">{v}</span>
                    <span className="block text-xs text-muted">
                      {v === "public" ? "Anyone can see and clone it. It shows up in Explore." : "Only you (and site moderators) can see it."}
                    </span>
                  </span>
                </label>
              ))}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={pending || visibility === repo.visibility}
                  onClick={() => save("visibility", { visibility })}
                  className={buttonClass.secondary}
                >
                  Change visibility
                </button>
                {note("visibility")}
              </div>
            </div>
          </Card>
        </>
      )}

      {repo.viewer?.canDelete && (
        <section className="rounded-xl border border-red-400/30 bg-red-400/[0.04]">
          <div className="border-b border-red-400/20 px-4 py-3">
            <h2 className="text-sm font-semibold text-red-200">Delete this repository</h2>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-sm text-muted">
              This deletes all files, history, branches and stars for good. Type <span className="font-mono text-fg">{repo.fullName}</span> to confirm.
            </p>
            <div className="flex flex-wrap gap-3">
              <input
                aria-label="Confirm repository name"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={`${inputClass} max-w-sm font-mono`}
                placeholder={repo.fullName}
              />
              <button
                type="button"
                disabled={pending || confirm !== repo.fullName}
                onClick={() =>
                  start(async () => {
                    const res = await deleteRepo(owner, repo.name);
                    if (res && !res.ok) setMsg({ ok: false, text: res.error, where: "delete" });
                  })
                }
                className={buttonClass.danger}
              >
                Delete repository
              </button>
            </div>
            {note("delete")}
          </div>
        </section>
      )}
    </div>
  );
}
