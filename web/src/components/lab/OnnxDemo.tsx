"use client";

import { useEffect, useRef, useState } from "react";
import type { BrowserTask } from "@/config/browserModels";

type Out = { labels?: { label: string; score: number }[]; similarity?: { text: string; score: number }[]; ms: number };
type Message = { type: "ready" } | { type: "progress"; loaded: number; total: number } | { type: "running" } | { type: "result"; out: Out } | { type: "error"; text: string };

/**
 * Runs an ONNX model with transformers.js inside a sandboxed frame. The frame has no access to this
 * page, its cookies or its API: it only receives the input and posts back the result.
 */
export default function OnnxDemo({ model, task, size, samples }: { model: string; task: BrowserTask; size?: string; samples?: string[] }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [started, setStarted] = useState(false);
  const pending = useRef<unknown>(null);
  const ready = useRef(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [out, setOut] = useState<Out | null>(null);
  const [text, setText] = useState(samples?.[0] ?? "");
  const [others, setOthers] = useState((samples?.slice(1) ?? []).join("\n"));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data as Message;
      if (m.type === "ready") {
        ready.current = true;
        if (pending.current) frame.current.contentWindow!.postMessage(pending.current, "*");
        pending.current = null;
      } else if (m.type === "progress") {
        setStatus(`Downloading the model: ${(m.loaded / 1e6).toFixed(1)}${m.total ? ` of ${(m.total / 1e6).toFixed(1)}` : ""} MB`);
      } else if (m.type === "running") setStatus("Running on your device…");
      else if (m.type === "result") {
        setStatus("");
        setOut(m.out);
      } else if (m.type === "error") {
        setStatus("");
        setError(m.text);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setOut(null);
    const lines = others.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 8);
    if (task === "image-classification" ? !file : !text.trim() || (task === "sentence-similarity" && !lines.length)) {
      return setError(task === "image-classification" ? "Choose an image first." : task === "sentence-similarity" ? "Enter a sentence and at least one to compare it with." : "Enter some text first.");
    }
    const message = { model, task, text: text.trim(), others: lines, image: file ? await file.arrayBuffer() : undefined };
    setStatus("Starting…");
    setStarted(true);
    if (ready.current) frame.current?.contentWindow?.postMessage(message, "*");
    else pending.current = message;
  };

  return (
    <form onSubmit={run} className="space-y-4">
      {task === "image-classification" ? (
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the visitor's own file */}
          {preview && <img src={preview} alt="Your image" className="size-24 rounded-lg border border-line object-cover" />}
          <label className="text-sm text-soft">
            <span className="mb-1 block">Choose an image</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPreview(f ? URL.createObjectURL(f) : "");
                setOut(null);
              }}
              className="block max-w-full text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-line-strong file:bg-surface-2 file:px-3 file:py-1.5 file:text-fg"
            />
          </label>
        </div>
      ) : (
        <>
          <label className="block text-sm text-soft">
            {task === "sentence-similarity" ? "Sentence" : "Text"}
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-fg outline-none focus:border-brand/60"
            />
          </label>
          {task === "sentence-similarity" && (
            <label className="block text-sm text-soft">
              Compare with (one per line)
              <textarea
                value={others}
                onChange={(e) => setOthers(e.target.value)}
                rows={3}
                maxLength={3000}
                className="mt-1 w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-fg outline-none focus:border-brand/60"
              />
            </label>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!!status} className="rounded-lg bg-brand px-4 py-2 font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
          Run on my device
        </button>
        <span role="status" className="text-xs text-muted">
          {status || (!started && size ? `Downloads about ${size} from Hugging Face the first time` : "")}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      {out && (
        <div aria-live="polite">
          <ul className="space-y-2.5">
            {(out.labels?.map((l) => ({ text: l.label, value: l.score, shown: `${(l.score * 100).toFixed(1)}%` })) ??
              out.similarity?.map((s) => ({ text: s.text, value: Math.max(0, s.score), shown: s.score.toFixed(3) })) ??
              []
            ).map((r) => (
              <li key={r.text}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0 wrap-anywhere text-soft">{r.text}</span>
                  <span className="font-semibold tabular-nums text-fg">{r.shown}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/5" aria-hidden="true">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(1, r.value * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Ran on your device in {Math.round(out.ms)} ms, not counting the download.</p>
        </div>
      )}
      {started && <iframe ref={frame} src="/lab/runner.html" sandbox="allow-scripts" title="Model runner" className="hidden" />}
    </form>
  );
}
