"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonClass, inputClass } from "@/components/admin/ui";
import { formatBytes } from "@/lib/repos-shared";

type Picked = { file: File; path: string };

/** Read a dropped folder recursively (Chrome/Edge/Firefox/Safari all support webkitGetAsEntry). */
async function readEntry(entry: FileSystemEntry, prefix: string, out: Picked[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    out.push({ file, path: prefix + entry.name });
  } else if (entry.isDirectory) {
    if (entry.name === ".git") return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries returns at most ~100 entries per call
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const child of batch) await readEntry(child, `${prefix}${entry.name}/`, out);
    }
  }
}

export function Uploader({
  owner,
  name,
  branch,
  dir,
  maxFileMb,
  cancelHref,
}: {
  owner: string;
  name: string;
  branch: string;
  dir: string;
  maxFileMb: number;
  cancelHref: string;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<Picked[]>([]);
  const [message, setMessage] = useState("");
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const add = (more: Picked[]) =>
    setFiles((prev) => {
      const byPath = new Map(prev.map((p) => [p.path, p]));
      for (const m of more) byPath.set(m.path, m);
      return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
    });

  const tooBig = files.filter((f) => f.file.size > maxFileMb * 1024 * 1024);
  const total = files.reduce((n, f) => n + f.file.size, 0);
  const defaultMessage = files.length === 1 ? `Upload ${files[0].path.split("/").pop()}` : `Upload ${files.length} files`;

  const upload = () => {
    setError(null);
    const form = new FormData();
    for (const f of files) {
      form.append("files", f.file, f.file.name);
      form.append("paths", f.path);
    }
    form.append("dir", dir);
    form.append("branch", branch);
    form.append("message", message.trim() || defaultMessage);
    // XHR (not fetch) for upload progress
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(e.loaded / e.total);
    xhr.onload = () => {
      setProgress(null);
      let body: { detail?: unknown } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
        router.push(`/${owner}/${name}/tree/${enc(branch)}${dir ? `/${enc(dir)}` : ""}`);
        router.refresh();
      } else if (xhr.status === 401) router.push("/login");
      else setError(typeof body.detail === "string" ? body.detail.charAt(0).toUpperCase() + body.detail.slice(1) : `Upload failed (${xhr.status})`);
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("Upload failed: network error");
    };
    setProgress(0);
    xhr.send(form);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setOver(false);
          const out: Picked[] = [];
          const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
          if (entries.length) for (const en of entries) await readEntry(en, "", out);
          else for (const f of e.dataTransfer.files) out.push({ file: f, path: f.name });
          add(out);
        }}
        className={`grid place-items-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition ${over ? "border-brand bg-brand/5" : "border-line-strong bg-surface"}`}
      >
        <svg viewBox="0 0 24 24" className="mb-3 size-9 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        <p className="text-sm text-fg">Drag files or folders here</p>
        <p className="mt-1 text-xs text-muted">
          or{" "}
          <button type="button" onClick={() => fileInput.current?.click()} className="text-brand-hover hover:underline">
            choose files
          </button>{" "}
          ·{" "}
          <button type="button" onClick={() => folderInput.current?.click()} className="text-brand-hover hover:underline">
            choose a folder
          </button>
        </p>
        <p className="mt-2 text-xs text-muted">Up to {maxFileMb} MB per file. Large-file (LFS) support for model weights is coming.</p>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            add([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.name })));
            e.target.value = "";
          }}
        />
        <input
          ref={folderInput}
          type="file"
          multiple
          hidden
          // @ts-expect-error -- non-standard but supported everywhere
          webkitdirectory=""
          onChange={(e) => {
            add([...(e.target.files ?? [])].filter((f) => !/(^|\/)\.git\//.test(f.webkitRelativePath)).map((f) => ({ file: f, path: f.webkitRelativePath || f.name })));
            e.target.value = "";
          }}
        />
      </div>

      {files.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <header className="flex items-center justify-between border-b border-line px-4 py-2 text-sm">
            <span className="text-soft">
              {files.length} {files.length === 1 ? "file" : "files"} · {formatBytes(total)}
              {dir && (
                <span className="text-muted">
                  {" "}
                  → <span className="font-mono">{dir}/</span>
                </span>
              )}
            </span>
            <button type="button" onClick={() => setFiles([])} className="text-xs text-muted hover:text-fg">
              Clear
            </button>
          </header>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {files.map((f) => {
              const big = f.file.size > maxFileMb * 1024 * 1024;
              return (
                <li key={f.path} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                  <span className={`min-w-0 flex-1 truncate font-mono text-xs ${big ? "text-red-300" : "text-soft"}`}>{f.path}</span>
                  <span className={`text-xs ${big ? "text-red-300" : "text-muted"}`}>{formatBytes(f.file.size)}</span>
                  <button type="button" onClick={() => setFiles((p) => p.filter((x) => x.path !== f.path))} className="text-xs text-muted hover:text-fg" aria-label={`Remove ${f.path}`}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tooBig.length > 0 && (
        <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">
          {tooBig.length === 1 ? `${tooBig[0].path} is` : `${tooBig.length} files are`} over {maxFileMb} MB. Remove {tooBig.length === 1 ? "it" : "them"} to continue.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="min-w-64 flex-1">
          <span className="mb-1.5 block text-xs font-medium text-soft">Commit message</span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder={files.length ? defaultMessage : "Upload files"} className={inputClass} />
        </label>
        <Link href={cancelHref} className={buttonClass.ghost}>
          Cancel
        </Link>
        <button type="button" onClick={upload} disabled={!files.length || tooBig.length > 0 || progress !== null} className={buttonClass.primary}>
          {progress !== null ? `Uploading… ${Math.round(progress * 100)}%` : "Commit changes"}
        </button>
      </div>
      {progress !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full bg-brand transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
