/**
 * Per-browser appearance: accent colour, background, text colour and interface size.
 * Stored in localStorage as the prefs plus the CSS variables they resolve to, so the
 * inline script in the root layout can apply them before first paint (no flash).
 */

export const APPEARANCE_KEY = "gg-appearance";

export type Appearance = {
  /** Hex accent; replaces the orange on buttons, links, highlights and glows */
  accent: string;
  background: keyof typeof BACKGROUNDS;
  /** Preset id, or "custom" to use textCustom */
  text: keyof typeof TEXTS | "custom";
  textCustom: string;
  /** Interface size in percent of the browser's default (100 = as designed) */
  size: number;
};

export const ACCENTS = [
  { id: "orange", label: "Orange", hex: "#f07a2a" },
  { id: "amber", label: "Amber", hex: "#f5a524" },
  { id: "red", label: "Red", hex: "#ef4444" },
  { id: "pink", label: "Pink", hex: "#ec4899" },
  { id: "purple", label: "Purple", hex: "#a78bfa" },
  { id: "blue", label: "Blue", hex: "#3b82f6" },
  { id: "teal", label: "Teal", hex: "#14b8a6" },
  { id: "green", label: "Green", hex: "#22c55e" },
] as const;

export const BACKGROUNDS = {
  charcoal: { label: "Charcoal", ink: "#0e0e10", surface: "#161618", surface2: "#1f1f22", stone: "#131315" },
  black: { label: "Black", ink: "#000000", surface: "#0d0d0e", surface2: "#18181a", stone: "#070708" },
  slate: { label: "Slate", ink: "#0f1219", surface: "#161b24", surface2: "#1f2530", stone: "#12161e" },
  midnight: { label: "Midnight", ink: "#0b0e17", surface: "#121725", surface2: "#1a2033", stone: "#0e1220" },
  mocha: { label: "Mocha", ink: "#12100e", surface: "#1a1715", surface2: "#24201d", stone: "#161311" },
} as const;

export const TEXTS = {
  neutral: { label: "Neutral", fg: "#ededee", soft: "#cacacd", muted: "#8e8e94", olive: "#b4b4ba" },
  bright: { label: "High contrast", fg: "#ffffff", soft: "#e4e4e7", muted: "#a1a1aa", olive: "#c8c8cd" },
  warm: { label: "Warm", fg: "#f2ece4", soft: "#d6cec4", muted: "#9a9189", olive: "#bdb4aa" },
  cool: { label: "Cool", fg: "#e8edf5", soft: "#c5cdd9", muted: "#8a94a3", olive: "#aeb7c4" },
} as const;

export const SIZES = [
  { value: 80, label: "Compact" },
  { value: 90, label: "Small" },
  { value: 100, label: "Default" },
  { value: 110, label: "Large" },
  { value: 125, label: "Larger" },
] as const;

export const DEFAULT_APPEARANCE: Appearance = {
  accent: "#f07a2a",
  background: "charcoal",
  text: "neutral",
  textCustom: "#ededee",
  size: 100,
};

const HEX = /^#[0-9a-f]{6}$/i;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** a·w + b·(1-w), channel by channel */
const mix = (a: string, b: string, w: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return toHex(x.map((v, i) => v * w + y[i] * (1 - w)));
};

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Fill in anything missing or malformed with the default. */
export function normalize(raw: unknown): Appearance {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<Appearance>;
  const d = DEFAULT_APPEARANCE;
  return {
    accent: typeof p.accent === "string" && HEX.test(p.accent) ? p.accent.toLowerCase() : d.accent,
    background: p.background && p.background in BACKGROUNDS ? p.background : d.background,
    text: p.text && (p.text === "custom" || p.text in TEXTS) ? p.text : d.text,
    textCustom: typeof p.textCustom === "string" && HEX.test(p.textCustom) ? p.textCustom.toLowerCase() : d.textCustom,
    size: typeof p.size === "number" && p.size >= 75 && p.size <= 150 ? p.size : d.size,
  };
}

/** The CSS custom properties (and root font size) a set of prefs resolves to. */
export function resolveVars(p: Appearance): Record<string, string> {
  const bg = BACKGROUNDS[p.background];
  const text =
    p.text === "custom"
      ? { fg: p.textCustom, soft: mix(p.textCustom, bg.ink, 0.82), muted: mix(p.textCustom, bg.ink, 0.56), olive: mix(p.textCustom, bg.ink, 0.72) }
      : TEXTS[p.text];
  // Readable label colour on accent-filled buttons
  const onAccent = luminance(p.accent) > 0.18 ? mix(p.accent, "#000000", 0.1) : "#ffffff";
  return {
    "--color-brand": p.accent,
    "--color-brand-hover": mix(p.accent, "#ffffff", 0.78),
    "--color-brand-fg": onAccent,
    "--color-ink": bg.ink,
    "--color-surface": bg.surface,
    "--color-surface-2": bg.surface2,
    "--color-stone": bg.stone,
    "--color-fg": text.fg,
    "--color-soft": text.soft,
    "--color-muted": text.muted,
    "--color-olive": text.olive,
    "font-size": `${p.size}%`,
  };
}

export function isDefault(p: Appearance) {
  const d = DEFAULT_APPEARANCE;
  return p.accent === d.accent && p.background === d.background && p.text === d.text && p.size === d.size;
}

/** Set (or clear, for the default look) the variables on <html> and remember them. */
export function applyAppearance(p: Appearance) {
  const style = document.documentElement.style;
  const vars = resolveVars(p);
  for (const k of Object.keys(vars)) style.removeProperty(k);
  try {
    if (isDefault(p)) {
      localStorage.removeItem(APPEARANCE_KEY);
      return;
    }
    for (const [k, v] of Object.entries(vars)) style.setProperty(k, v);
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ prefs: p, vars }));
  } catch {
    // Storage blocked (private mode etc.): the look still applies for this page view
    for (const [k, v] of Object.entries(vars)) style.setProperty(k, v);
  }
  window.dispatchEvent(new Event("appearancechange"));
}

export function loadAppearance(): Appearance {
  try {
    return normalize(JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? "null")?.prefs);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/**
 * Runs in <head> before paint. Kept tiny and dependency-free; only accepts
 * custom properties and font-size with plain colour/percent values.
 */
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)})||"null");if(!a||!a.vars)return;var s=document.documentElement.style;for(var k in a.vars){var v=String(a.vars[k]);if((/^--color-[a-z0-9-]+$/.test(k)&&/^#[0-9a-f]{6}$/i.test(v))||(k==="font-size"&&/^\\d{2,3}%$/.test(v)))s.setProperty(k,v)}}catch(e){}})();`;
