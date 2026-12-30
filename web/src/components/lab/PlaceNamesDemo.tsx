"use client";

import { useRef, useState } from "react";
import { PLACE_NAMES } from "@/config/browserModels";
import { cleanPrefix, decode, generateMany, type PlaceNames } from "@/lib/placenames";

const COUNT = 8;

/** Invents town names on the visitor's device. With several models, the same prefix goes to each. */
export default function PlaceNamesDemo({ ids }: { ids: string[] }) {
  const cache = useRef(new Map<string, PlaceNames>());
  const [prefix, setPrefix] = useState("");
  const [heat, setHeat] = useState(0.9);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [out, setOut] = useState<{ id: string; names: string[] }[] | null>(null);
  const [ms, setMs] = useState(0);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const models = await Promise.all(
        ids.map(async (id) => {
          const have = cache.current.get(id);
          if (have) return have;
          const res = await fetch(PLACE_NAMES[id].file);
          if (!res.ok) throw new Error();
          const m = decode(await res.json());
          cache.current.set(id, m);
          return m;
        }),
      );
      const start = performance.now();
      setOut(models.map((m, i) => ({ id: ids[i], names: generateMany(m, cleanPrefix(m, prefix), COUNT, heat) })));
      setMs(performance.now() - start);
    } catch {
      setError("The weights didn't load. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={run} className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 text-sm text-soft">
          Starts with
          <input
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            maxLength={12}
            placeholder="any letters, or leave empty"
            autoComplete="off"
            className="mt-1 w-full rounded-lg border border-line bg-ink/60 px-3 py-2 text-fg outline-none placeholder:text-muted/70 focus:border-brand/60"
          />
        </label>
        <label className="w-44 text-sm text-soft">
          <span className="flex justify-between">
            Randomness <span className="tabular-nums text-muted">{heat.toFixed(1)}</span>
          </span>
          <input type="range" min={0.3} max={1.5} step={0.1} value={heat} onChange={(e) => setHeat(Number(e.target.value))} className="mt-3 mb-2 w-full accent-brand" />
        </label>
        <button type="submit" disabled={busy} className="rounded-lg bg-brand px-4 py-2 font-medium text-brand-fg transition hover:bg-brand-hover disabled:opacity-50">
          {busy ? "Loading…" : out ? "Again" : "Invent names"}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div aria-live="polite">
        {out && (
          <>
            <div className={`grid gap-4 ${out.length > 1 ? "sm:grid-cols-2" : ""}`}>
              {out.map((o) => (
                <div key={o.id} className="rounded-lg border border-line bg-ink/40 p-4">
                  {out.length > 1 && <p className="mb-2 text-sm font-medium text-fg">{PLACE_NAMES[o.id].name}</p>}
                  {o.names.length ? (
                    <ul className={`grid gap-x-6 gap-y-1 text-soft ${out.length > 1 ? "" : "sm:grid-cols-2"}`}>
                      {o.names.map((n) => (
                        <li key={n} className="wrap-anywhere">
                          {n}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Nothing new came out. Raise the randomness or shorten the start.</p>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Ran on your device in {ms < 1 ? "under a millisecond" : `${Math.round(ms)} ms`}. Some invented names may match real places.</p>
          </>
        )}
      </div>
    </div>
  );
}
