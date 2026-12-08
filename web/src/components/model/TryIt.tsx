"use client";

import { useState } from "react";
import { TRY_MAX_BYTES, TRY_TASKS, type TryResult, type TryTask } from "@/lib/tryIt";
import type { MLModel } from "@/lib/types";

const PLACEHOLDER: Partial<Record<TryTask, string>> = {
  "text-generation": "Ask it anything…",
  "text-classification": "Paste a message to classify…",
  "sentence-similarity": "A sentence to compare against",
};

function Labels({ labels }: { labels: { label: string; score: number }[] }) {
  return (
    <ul className="space-y-2">
      {labels.map((l) => (
        <li key={l.label}>
          <div className="flex justify-between gap-3 text-xs">
            <span className="truncate text-soft">{l.label}</span>
            <span className="font-semibold tabular-nums text-fg">{(l.score * 100).toFixed(1)}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/5">
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(1, l.score * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Run the checkpoint on your own input, right on its page (Hugging Face Inference, via /api/try). */
export default function TryIt({ model, enabled }: { model: MLModel; enabled: boolean }) {
  const task = model.task as TryTask;
  const input = TRY_TASKS[task];
  const [text, setText] = useState("");
  const [sentences, setSentences] = useState(["", ""]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<TryResult | null>(null);

  if (!enabled) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">
        <span className="font-semibold text-soft">Try it</span> is off. Add <code className="font-mono text-soft">HF_TOKEN=hf_…</code> to{" "}
        <code className="font-mono text-soft">web/.env.local</code> to let visitors run this checkpoint here. Only shown in development.
      </div>
    );
  }

  const run = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    const form = new FormData();
    form.set("model", model.id);
    form.set("text", text);
    for (const s of sentences) form.append("sentence", s);
    if (file) form.set("file", file);
    try {
      const res = await fetch("/api/try", { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Something went wrong.");
      else setResult(body as TryResult);
    } catch {
      setError("Couldn't reach the site. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const ready = input === "text" ? !!text.trim() : input === "sentences" ? !!text.trim() && sentences.some((s) => s.trim()) : !!file;

  return (
    <section className="rounded-xl border border-brand/30 bg-brand/5 p-4" aria-label="Try it">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-fg">Try it</h3>
        <span className="text-[11px] text-muted">Runs on Hugging Face Inference</span>
      </div>

      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) run();
        }}
      >
        {(input === "text" || input === "sentences") && (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && ready && !busy) run();
            }}
            rows={input === "text" ? 3 : 2}
            maxLength={4000}
            placeholder={PLACEHOLDER[task]}
            aria-label={input === "text" ? "Input" : "Sentence to compare against"}
            className="w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60"
          />
        )}
        {input === "sentences" &&
          sentences.map((s, i) => (
            <input
              key={i}
              value={s}
              onChange={(e) => setSentences(sentences.map((x, j) => (j === i ? e.target.value : x)))}
              placeholder={`Sentence ${i + 1}`}
              aria-label={`Sentence ${i + 1}`}
              className="w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60"
            />
          ))}
        {(input === "image" || input === "audio") && (
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong bg-ink/40 px-3 py-3 text-sm text-muted hover:border-brand/50">
            <span className="rounded-md bg-fg/10 px-2.5 py-1 text-xs font-medium text-fg">Choose {input === "image" ? "an image" : "an audio file"}</span>
            <span className="truncate">{file ? file.name : `Up to ${TRY_MAX_BYTES / 1024 / 1024} MB`}</span>
            <input
              type="file"
              accept={input === "image" ? "image/*" : "audio/*"}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                const ok = f && f.size <= TRY_MAX_BYTES ? f : null;
                setResult(null);
                setSize(null);
                if (preview) URL.revokeObjectURL(preview);
                setPreview(ok?.type.startsWith("image/") ? URL.createObjectURL(ok) : null);
                setError(f && !ok ? "That file is over 5 MB." : "");
                setFile(ok);
              }}
            />
          </label>
        )}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!ready || busy}
            className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-brand-fg transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Running…" : "Run"}
          </button>
          {input === "text" && <span className="text-[11px] text-muted">Ctrl + Enter</span>}
        </div>
      </form>

      <div aria-live="polite" className="mt-3 empty:hidden">
        {error && <p className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {result?.kind === "text" && (
          <p className="whitespace-pre-wrap rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm leading-relaxed text-fg">{result.text || "(empty answer)"}</p>
        )}
        {result?.kind === "labels" && <Labels labels={result.labels} />}
        {preview && (
          <div className="relative mt-3 inline-block max-w-full overflow-hidden rounded-lg border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the visitor's own file */}
            <img src={preview} alt="Your image" className="block max-h-80 max-w-full" onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
            {result?.kind === "boxes" &&
              size &&
              result.boxes.map((b, i) => (
                <div
                  key={i}
                  className="absolute border-2 border-brand"
                  style={{
                    left: `${(b.box.xmin / size.w) * 100}%`,
                    top: `${(b.box.ymin / size.h) * 100}%`,
                    width: `${((b.box.xmax - b.box.xmin) / size.w) * 100}%`,
                    height: `${((b.box.ymax - b.box.ymin) / size.h) * 100}%`,
                  }}
                >
                  <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-brand px-1 text-[10px] font-medium text-brand-fg">
                    {b.label} {(b.score * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
          </div>
        )}
        {result?.kind === "boxes" && !result.boxes.length && <p className="text-sm text-muted">Nothing detected.</p>}
      </div>
    </section>
  );
}
