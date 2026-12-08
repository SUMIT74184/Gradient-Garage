"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { saveFile } from "@/app/(hub)/actions";
import { buttonClass, inputClass } from "@/components/admin/ui";

/** Create a new file or edit one (rename by changing the path). Saving makes one commit. */
export function FileEditor({
  owner,
  name,
  branch,
  mode,
  initialPath,
  initialContent = "",
  head,
  cancelHref,
}: {
  owner: string;
  name: string;
  branch: string;
  mode: "create" | "update";
  initialPath: string;
  initialContent?: string;
  head?: string;
  cancelHref: string;
}) {
  const [path, setPath] = useState(initialPath);
  const [content, setContent] = useState(initialContent);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = content !== initialContent || path !== initialPath;

  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, pending]);

  const cleanPath = path.trim().replace(/^\/+|\/+$/g, "");
  const defaultMessage =
    mode === "create" ? `Create ${cleanPath || "file"}` : cleanPath !== initialPath ? `Rename ${initialPath} to ${cleanPath}` : `Update ${cleanPath}`;

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await saveFile(owner, name, {
        action: mode,
        path: cleanPath,
        previousPath: mode === "update" ? initialPath : undefined,
        content,
        branch,
        message: message.trim() || defaultMessage,
        expectedHead: head,
      });
      // Success redirects; we only get here on failure
      if (res && !res.ok) setError({ text: res.error, field: res.fieldErrors ? Object.keys(res.fieldErrors)[0] : undefined });
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "s") {
          e.preventDefault();
          submit();
        }
      }}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-mono text-muted">
          {owner}/{name}
        </span>
        <span className="text-muted">/</span>
        <input
          aria-label="File path"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="path/to/file.py"
          autoFocus={mode === "create"}
          aria-invalid={error?.field === "path"}
          className={`${inputClass} max-w-md font-mono`}
        />
        <span className="text-xs text-muted">
          on <span className="font-mono text-soft">{branch}</span>
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-ink/60 focus-within:border-brand/50">
        <textarea
          aria-label="File contents"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => {
            // Tab inserts spaces instead of leaving the editor
            if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              const t = e.currentTarget;
              const { selectionStart: s, selectionEnd: end } = t;
              const next = content.slice(0, s) + "    " + content.slice(end);
              setContent(next);
              requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
            }
          }}
          spellCheck={false}
          autoFocus={mode === "update"}
          className="block min-h-[55vh] w-full resize-y bg-transparent p-4 font-mono text-[13px] leading-relaxed text-fg outline-none"
        />
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="min-w-64 flex-1">
          <span className="mb-1.5 block text-xs font-medium text-soft">Commit message</span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder={defaultMessage} className={inputClass} />
        </label>
        <Link href={cancelHref} className={buttonClass.ghost}>
          Cancel
        </Link>
        <button type="submit" disabled={pending || !cleanPath || (mode === "update" && !dirty)} className={buttonClass.primary}>
          {pending ? "Committing…" : "Commit changes"}
        </button>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">
          {error.text}
        </p>
      )}
    </form>
  );
}

/** Two-step delete (no browser dialog): Delete → Confirm. */
export function DeleteFileButton({ owner, name, branch, path, head }: { owner: string; name: string; branch: string; path: string; head: string }) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!armed)
    return (
      <button type="button" onClick={() => setArmed(true)} className="rounded-md px-2 py-1 text-xs text-red-300/80 hover:bg-red-400/10 hover:text-red-300">
        Delete
      </button>
    );
  return (
    <span className="inline-flex items-center gap-1.5">
      {error && <span className="text-xs text-red-300">{error}</span>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await saveFile(owner, name, { action: "delete", path, branch, message: `Delete ${path}`, expectedHead: head });
            if (res && !res.ok) setError(res.error);
          })
        }
        className="rounded-md border border-red-400/40 bg-red-400/15 px-2 py-1 text-xs font-medium text-red-200 hover:bg-red-400/25"
      >
        {pending ? "Deleting…" : "Confirm delete"}
      </button>
      <button type="button" onClick={() => setArmed(false)} className="rounded-md px-2 py-1 text-xs text-muted hover:text-fg">
        Cancel
      </button>
    </span>
  );
}
