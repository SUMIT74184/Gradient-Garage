"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { linkRepo } from "@/app/(hub)/actions";
import { Card, buttonClass, inputClass } from "@/components/admin/ui";
import { useAdminUser } from "@/components/admin/AdminUser";
import { can } from "@/lib/auth-shared";

/** Team: link a public hosted repo to this catalog item, so its drawer shows "Browse files". */
export function LinkRepoCard({ itemId, current }: { itemId: string; current: string | null }) {
  const user = useAdminUser();
  const [value, setValue] = useState(current ?? "");
  const [saved, setSaved] = useState(current);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const editor = can(user, "editor");
  const save = (repo: string | null) =>
    start(async () => {
      const res = await linkRepo(itemId, repo);
      if (res.ok) {
        setSaved(res.data.hostedRepo);
        setValue(res.data.hostedRepo ?? "");
        setMsg({ ok: true, text: res.data.hostedRepo ? "Linked." : "Unlinked." });
      } else setMsg({ ok: false, text: res.error });
    });
  return (
    <Card title="Hosted repository">
      <div className="space-y-3">
        <p className="text-sm text-muted">
          A public repo on this site with this item&apos;s files. Visitors get a &ldquo;Browse files&rdquo; link in the drawer.
          {saved && (
            <>
              {" "}
              Now:{" "}
              <Link href={`/${saved}`} className="font-mono text-brand-hover hover:underline">
                {saved}
              </Link>
            </>
          )}
        </p>
        {editor && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(value.trim() || null);
            }}
            className="flex flex-wrap gap-2"
          >
            <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="username/repo" aria-label="Repository" className={`${inputClass} max-w-xs font-mono`} />
            <button type="submit" disabled={pending || (value.trim() || null) === saved} className={buttonClass.secondary}>
              {value.trim() ? "Link" : "Unlink"}
            </button>
          </form>
        )}
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}
      </div>
    </Card>
  );
}
