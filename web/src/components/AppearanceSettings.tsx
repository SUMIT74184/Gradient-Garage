"use client";

import { useEffect, useState } from "react";
import {
  ACCENTS,
  BACKGROUNDS,
  DEFAULT_APPEARANCE,
  SIZES,
  TEXTS,
  applyAppearance,
  isDefault,
  loadAppearance,
  type Appearance,
} from "@/lib/appearance";

const swatchRing = (on: boolean) =>
  `relative grid size-8 place-items-center rounded-full border transition ${
    on ? "border-fg ring-2 ring-fg/30 ring-offset-2 ring-offset-surface" : "border-line-strong hover:scale-110"
  }`;

const option = (on: boolean) =>
  `rounded-lg border px-3 py-2 text-left text-sm transition ${
    on ? "border-brand bg-brand/10 text-fg" : "border-line bg-surface-2 text-soft hover:border-line-strong hover:text-fg"
  }`;

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 border-t border-line py-5 first:border-t-0 first:pt-0 md:grid-cols-[200px_1fr] md:gap-6">
      <div>
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        <p className="mt-0.5 text-xs text-muted">{hint}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Account → Appearance. Every change previews immediately and is remembered in this browser. */
export default function AppearanceSettings() {
  const [prefs, setPrefs] = useState<Appearance | null>(null);

  // localStorage only exists in the browser; read it once after mount
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of saved prefs after hydration
  useEffect(() => setPrefs(loadAppearance()), []);

  if (!prefs) return <div className="h-80 animate-pulse rounded-xl bg-fg/5" aria-busy="true" aria-label="Loading appearance settings" />;

  const update = (patch: Partial<Appearance>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    applyAppearance(next);
  };
  const customAccent = !ACCENTS.some((a) => a.hex === prefs.accent);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="rounded-xl border border-line bg-surface p-5">
        <Row title="Theme colour" hint="Buttons, links, highlights and glows across the site.">
          <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label="Theme colour">
            {ACCENTS.map((a) => {
              const on = prefs.accent === a.hex;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={a.label}
                  title={a.label}
                  onClick={() => update({ accent: a.hex })}
                  className={swatchRing(on)}
                  style={{ background: a.hex, color: "#fff" }}
                >
                  {on && <Check />}
                </button>
              );
            })}
            <label
              title="Pick any colour"
              className={`${swatchRing(customAccent)} cursor-pointer overflow-hidden`}
              style={{ background: customAccent ? prefs.accent : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
            >
              <span className="sr-only">Custom theme colour</span>
              {customAccent && <Check />}
              <input type="color" value={prefs.accent} onChange={(e) => update({ accent: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
            <span className="ms-1 font-mono text-xs text-muted">{prefs.accent}</span>
          </div>
        </Row>

        <Row title="Background" hint="The base tone of pages, cards and menus.">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label="Background">
            {(Object.keys(BACKGROUNDS) as (keyof typeof BACKGROUNDS)[]).map((id) => {
              const b = BACKGROUNDS[id];
              const on = prefs.background === id;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} onClick={() => update({ background: id })} className={option(on)}>
                  <span className="mb-2 flex h-8 overflow-hidden rounded-md border border-line-strong">
                    <span className="flex-1" style={{ background: b.ink }} />
                    <span className="flex-1" style={{ background: b.surface }} />
                    <span className="flex-1" style={{ background: b.surface2 }} />
                  </span>
                  {b.label}
                </button>
              );
            })}
          </div>
        </Row>

        <Row title="Text colour" hint="Headings and body text; secondary text follows it.">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Text colour">
            {(Object.keys(TEXTS) as (keyof typeof TEXTS)[]).map((id) => {
              const t = TEXTS[id];
              const on = prefs.text === id;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} onClick={() => update({ text: id })} className={`${option(on)} flex items-center gap-2`}>
                  <span className="size-3.5 rounded-full border border-line-strong" style={{ background: t.fg }} />
                  {t.label}
                </button>
              );
            })}
            <label className={`${option(prefs.text === "custom")} flex cursor-pointer items-center gap-2`}>
              <input
                type="color"
                value={prefs.textCustom}
                onChange={(e) => update({ text: "custom", textCustom: e.target.value })}
                onClick={() => prefs.text !== "custom" && update({ text: "custom" })}
                className="size-4 cursor-pointer rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch-wrapper]:p-0"
                aria-label="Custom text colour"
              />
              Custom
            </label>
          </div>
        </Row>

        <Row title="Interface size" hint="Scales text and spacing on every page, like browser zoom.">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Interface size">
            {SIZES.map((s) => {
              const on = prefs.size === s.value;
              return (
                <button key={s.value} type="button" role="radio" aria-checked={on} onClick={() => update({ size: s.value })} className={option(on)}>
                  <span className="block font-medium">{s.label}</span>
                  <span className="text-xs text-muted">{s.value}%</span>
                </button>
              );
            })}
          </div>
        </Row>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-xs text-muted">Saved automatically in this browser.</p>
          <button
            type="button"
            disabled={isDefault(prefs)}
            onClick={() => update(DEFAULT_APPEARANCE)}
            className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-1.5 text-sm font-medium text-fg transition hover:bg-fg/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Reset to default
          </button>
        </div>
      </div>

      {/* Live preview: uses the same variables, so it shows exactly what the site will look like */}
      <aside aria-label="Preview" className="h-fit rounded-xl border border-line bg-ink p-4 xl:sticky xl:top-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">Preview</p>
        <div className="mt-3 rounded-lg border border-line bg-surface p-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-brand">Model</p>
          <h4 className="mt-1 font-semibold text-fg">tiny-llama-chat</h4>
          <p className="mt-1 text-sm text-soft">A small chat model fine-tuned for short answers.</p>
          <p className="mt-1 text-xs text-muted">Updated 3 days ago · Apache-2.0</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs text-brand-hover">text-generation</span>
            <span className="rounded-md bg-fg/5 px-2 py-0.5 text-xs text-soft">1.1B</span>
          </div>
          <div className="mt-4 flex gap-2">
            <span className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg">Primary</span>
            <span className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-fg">Secondary</span>
          </div>
          <p className="mt-3 text-sm">
            <span className="text-brand-hover underline underline-offset-2">A link</span>
          </p>
        </div>
      </aside>
    </div>
  );
}
