import { useId, type ReactNode } from "react";

export function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Seeded PRNG (mulberry32): same model id, same artwork on server and client. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rand = () => number;
export const r1 = (n: number) => Math.round(n * 10) / 10;

/*
 * Every scene draws in a 400×96 box and keeps to the right (x ≥ ~170),
 * leaving the left side clear for the task label and Playground chip.
 */

/** A row of token pills from x0 to x1; returns the x where the row ended. */
export function tokenRow(r: Rand, x0: number, x1: number, y: number, key: string, cls = "fill-fg/12") {
  const out: ReactNode[] = [];
  let x = x0;
  for (let i = 0; x < x1; i++) {
    const w = Math.min(r1(12 + r() * 30), x1 - x);
    if (w < 6) break;
    out.push(<rect key={`${key}${i}`} x={r1(x)} y={y} width={w} height={7} rx={3.5} className={cls} />);
    x += w + 5;
  }
  return { nodes: out, end: x };
}

function TextGeneration({ seed }: { seed: number }) {
  const r = seeded(seed);
  const rows = [22, 36, 50].map((y, i) => tokenRow(r, 178, 384, y, `t${i}`, i === 0 ? "fill-gold-300/35" : "fill-fg/12").nodes);
  const last = tokenRow(r, 178, 220 + r() * 70, 64, "l");
  const genW = r1(18 + r() * 16);
  return (
    <g>
      {rows}
      {last.nodes}
      <rect x={r1(last.end)} y={64} width={genW} height={7} rx={3.5} className="fill-brand" />
      <rect x={r1(last.end + genW + 4)} y={61} width={2} height={13} rx={1} className="animate-pulse fill-brand-hover" />
      <rect x={r1(last.end + genW + 14)} y={64} width={22} height={7} rx={3.5} className="fill-brand/25" />
    </g>
  );
}

function Embedding({ seed }: { seed: number }) {
  const r = seeded(seed);
  const o = { x: 186, y: 84 };
  const ca = { x: 236 + r() * 20, y: 30 + r() * 10 };
  const cb = { x: 318 + r() * 24, y: 50 + r() * 10 };
  const cloud = (c: { x: number; y: number }, n: number, cls: string, k: string) =>
    Array.from({ length: n }, (_, i) => {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 20;
      return <circle key={k + i} cx={r1(c.x + Math.cos(a) * d * 1.4)} cy={r1(c.y + Math.sin(a) * d * 0.8)} r={2.1} className={cls} />;
    });
  const ang = (p: { x: number; y: number }) => Math.atan2(p.y - o.y, p.x - o.x);
  const a1 = ang(ca);
  const a2 = ang(cb);
  const R = 30;
  const arc = `M${r1(o.x + Math.cos(a1) * R)} ${r1(o.y + Math.sin(a1) * R)}A${R} ${R} 0 0 1 ${r1(o.x + Math.cos(a2) * R)} ${r1(o.y + Math.sin(a2) * R)}`;
  const cos = Math.cos(a2 - a1).toFixed(2);
  return (
    <g>
      {cloud(ca, 22, "fill-fg/35", "a")}
      {cloud(cb, 22, "fill-brand/70", "b")}
      <path d={`M${o.x} ${o.y}L${r1(ca.x)} ${r1(ca.y)}`} strokeWidth={1.4} strokeLinecap="round" className="stroke-soft/70" />
      <path d={`M${o.x} ${o.y}L${r1(cb.x)} ${r1(cb.y)}`} strokeWidth={1.4} strokeLinecap="round" className="stroke-brand-hover" />
      <circle cx={r1(ca.x)} cy={r1(ca.y)} r={3} className="fill-soft" />
      <circle cx={r1(cb.x)} cy={r1(cb.y)} r={3} className="fill-brand-hover" />
      <circle cx={o.x} cy={o.y} r={2.2} className="fill-fg/60" />
      <path d={arc} fill="none" strokeWidth={1} strokeDasharray="2 2" className="stroke-gold-300/70" />
      <text x={o.x + 36} y={o.y - 3} className="fill-gold-300 font-mono" fontSize={8}>
        cos {cos}
      </text>
    </g>
  );
}

function Speech({ seed }: { seed: number }) {
  const r = seeded(seed);
  const bars: ReactNode[] = [];
  const split = 260 + r() * 60;
  const phase = r() * 6;
  for (let x = 178; x <= 384; x += 4.5) {
    const env = 0.25 + 0.75 * Math.abs(Math.sin((x + phase * 20) / 26)) ** 1.5;
    const h = r1(Math.max(3, env * (0.35 + 0.65 * r()) * 50));
    bars.push(
      <rect key={x} x={r1(x)} y={r1(42 - h / 2)} width={2.4} height={h} rx={1.2} className={x < split ? "fill-brand" : "fill-fg/22"} />,
    );
  }
  const words = tokenRow(r, 178, split - 6, 76, "w", "fill-gold-300/55").nodes;
  return (
    <g>
      {bars}
      <path d={`M${r1(split - 1.5)} 12V72`} strokeWidth={1} className="stroke-brand-hover" />
      <circle cx={r1(split - 1.5)} cy={12} r={2.5} className="fill-brand-hover" />
      {words}
    </g>
  );
}

function Picture({ x, y, w, h, seed, id }: { x: number; y: number; w: number; h: number; seed: number; id: string }) {
  const r = seeded(seed);
  const sun = { x: x + w * (0.6 + r() * 0.25), y: y + h * (0.25 + r() * 0.15) };
  const p1 = y + h * (0.45 + r() * 0.15);
  return (
    <g>
      <clipPath id={id}>
        <rect x={x} y={y} width={w} height={h} rx={6} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={y} width={w} height={h} className="fill-fg/6" />
        <circle cx={r1(sun.x)} cy={r1(sun.y)} r={h * 0.13} className="fill-gold-300/80" />
        <path d={`M${x} ${y + h}L${x} ${r1(p1 + 10)}L${r1(x + w * 0.32)} ${r1(p1)}L${r1(x + w * 0.62)} ${r1(p1 + 18)}L${x + w} ${r1(p1 + 4)}V${y + h}Z`} className="fill-brand/55" />
        <path d={`M${x} ${y + h}L${r1(x + w * 0.2)} ${r1(p1 + 20)}L${r1(x + w * 0.5)} ${r1(p1 + 12)}L${x + w} ${r1(p1 + 26)}V${y + h}Z`} className="fill-brand/80" />
      </g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="none" strokeWidth={1} className="stroke-fg/20" />
    </g>
  );
}

function Brackets({ x, y, w, h, cls, s = 7 }: { x: number; y: number; w: number; h: number; cls: string; s?: number }) {
  const X = x + w;
  const Y = y + h;
  return (
    <path
      d={`M${x} ${y + s}V${y}H${x + s}M${X - s} ${y}H${X}V${y + s}M${X} ${Y - s}V${Y}H${X - s}M${x + s} ${Y}H${x}V${Y - s}`}
      fill="none"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cls}
    />
  );
}

function ImageClassification({ seed, uid }: { seed: number; uid: string }) {
  const r = seeded(seed);
  const scores = [0.86 + r() * 0.12, 0.08 + r() * 0.12, 0.02 + r() * 0.06];
  return (
    <g>
      <Picture x={190} y={18} w={84} h={60} seed={seed + 1} id={`${uid}p`} />
      <Brackets x={184} y={12} w={96} h={72} cls="stroke-brand-hover" />
      {scores.map((s, i) => (
        <g key={i}>
          <rect x={296} y={26 + i * 18} width={r1(14 + r() * 14)} height={6} rx={3} className={i === 0 ? "fill-fg/45" : "fill-fg/18"} />
          <rect x={296} y={35 + i * 18} width={86} height={3} rx={1.5} className="fill-fg/8" />
          <rect x={296} y={35 + i * 18} width={r1(86 * s)} height={3} rx={1.5} className={i === 0 ? "fill-brand" : "fill-fg/30"} />
          {i === 0 && (
            <text x={382} y={31} textAnchor="end" className="fill-gold-300 font-mono" fontSize={8}>
              {Math.round(s * 100)}%
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

function ObjectDetection({ seed }: { seed: number }) {
  const r = seeded(seed);
  const objs = [0, 1, 2].map((i) => {
    const w = r1(28 + r() * 26);
    const h = r1(20 + r() * 34);
    const x = r1(186 + i * 68 + r() * 10);
    return { x, y: r1(84 - h), w, h, round: r() > 0.5 };
  });
  const styles = [
    { box: "stroke-brand", tag: "fill-brand", conf: 0.9 + r() * 0.09 },
    { box: "stroke-gold-300", tag: "fill-gold-300", conf: 0.78 + r() * 0.12 },
    { box: "stroke-fg/40", tag: "fill-fg/40", conf: 0.4 + r() * 0.2 },
  ];
  return (
    <g>
      <path d="M176 84.5H388" strokeWidth={1} className="stroke-fg/15" />
      {objs.map((o, i) =>
        o.round ? (
          <ellipse key={`o${i}`} cx={o.x + o.w / 2} cy={o.y + o.h / 2} rx={o.w / 2} ry={o.h / 2} className="fill-fg/12" />
        ) : (
          <rect key={`o${i}`} x={o.x} y={o.y} width={o.w} height={o.h} rx={4} className="fill-fg/12" />
        ),
      )}
      {objs.map((o, i) => {
        const s = styles[i];
        const bx = o.x - 4;
        const by = o.y - 4;
        return (
          <g key={`b${i}`}>
            <rect x={bx} y={by} width={o.w + 8} height={o.h + 8} rx={2} fill="none" strokeWidth={1.2} strokeDasharray={i === 2 ? "3 3" : undefined} className={s.box} />
            <rect x={bx} y={by - 10} width={22} height={10} rx={2} className={s.tag} />
            <text x={bx + 11} y={by - 2.6} textAnchor="middle" className="fill-brand-fg font-mono" fontSize={7}>
              {s.conf.toFixed(2)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function pose(cx: number, a: number, k: number) {
  const pY = 54 + k * 6;
  const P = {
    head: [cx, 16],
    neck: [cx, 26],
    sL: [cx - 11, 29],
    sR: [cx + 11, 29],
    eL: [cx - 19 - 4 * a, 41 - 24 * a],
    eR: [cx + 19 + 4 * a, 41 - 24 * a],
    hL: [cx - 21 - 6 * a, 52 - 46 * a],
    hR: [cx + 21 + 6 * a, 52 - 46 * a],
    pelvis: [cx, pY],
    pL: [cx - 7, pY],
    pR: [cx + 7, pY],
    kL: [cx - 9 - 8 * k, pY + 15 - 5 * k],
    kR: [cx + 9 + 8 * k, pY + 15 - 5 * k],
    fL: [cx - 10 - 4 * k, 86],
    fR: [cx + 10 + 4 * k, 86],
  } as const;
  type J = keyof typeof P;
  const bones: [J, J][] = [
    ["neck", "pelvis"], ["sL", "sR"], ["sL", "eL"], ["eL", "hL"], ["sR", "eR"], ["eR", "hR"],
    ["pL", "pR"], ["pL", "kL"], ["kL", "fL"], ["pR", "kR"], ["kR", "fR"],
  ];
  return { P, bones };
}

function Skeleton({ cx, a, k, ghost }: { cx: number; a: number; k: number; ghost?: boolean }) {
  const { P, bones } = pose(cx, a, k);
  const pt = (p: readonly number[]) => p.map(r1).join(" ");
  return (
    <g>
      <circle cx={cx} cy={P.head[1]} r={6} fill="none" strokeWidth={1.6} className={ghost ? "stroke-fg/15" : "stroke-gold-300/90"} />
      {bones.map(([a1, b1]) => (
        <path key={a1 + b1} d={`M${pt(P[a1])}L${pt(P[b1])}`} strokeWidth={ghost ? 1.4 : 2} strokeLinecap="round" className={ghost ? "stroke-fg/15" : "stroke-gold-300/90"} />
      ))}
      {!ghost &&
        (Object.keys(P) as (keyof typeof P)[])
          .filter((j) => j !== "head" && j !== "pelvis")
          .map((j) => <circle key={j} cx={r1(P[j][0])} cy={r1(P[j][1])} r={2.4} className="fill-brand stroke-ink" strokeWidth={1} />)}
    </g>
  );
}

export function Keypoints({ seed }: { seed: number }) {
  const r = seeded(seed);
  const a = r();
  const k = r();
  const knee = pose(318, a, k).P.kR;
  const deg = Math.round(170 - k * 80);
  return (
    <g>
      <Skeleton cx={258} a={r()} k={r()} ghost />
      <Skeleton cx={318} a={a} k={k} />
      <circle cx={r1(knee[0])} cy={r1(knee[1])} r={8} fill="none" strokeWidth={1} strokeDasharray="2 2" className="stroke-brand-hover" />
      <text x={r1(knee[0] + 12)} y={r1(knee[1] + 3)} className="fill-gold-300 font-mono" fontSize={8}>
        {deg}°
      </text>
    </g>
  );
}

function TextClassification({ seed }: { seed: number }) {
  const r = seeded(seed);
  const rows = [26, 40, 54, 68].map((y, i) => tokenRow(r, 178, 280 - (i === 3 ? 30 : 0), y, `c${i}`).nodes);
  const pick = Math.floor(r() * 3);
  return (
    <g>
      {rows}
      <path d="M290 48h12m-4-4 4 4-4 4" fill="none" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" className="stroke-fg/40" />
      {[0, 1, 2].map((i) => {
        const on = i === pick;
        const y = 22 + i * 20;
        return (
          <g key={i}>
            <rect x={312} y={y} width={72} height={14} rx={7} strokeWidth={1} className={on ? "fill-brand/20 stroke-brand" : "fill-fg/6 stroke-fg/12"} />
            <circle cx={321} cy={y + 7} r={2.5} className={on ? "fill-brand-hover" : "fill-fg/25"} />
            <rect x={328} y={y + 5} width={r1(on ? 40 : 22 + r() * 18)} height={4} rx={2} className={on ? "fill-brand-hover/80" : "fill-fg/20"} />
          </g>
        );
      })}
    </g>
  );
}

function ImageToText({ seed, uid }: { seed: number; uid: string }) {
  const r = seeded(seed);
  const lines = [36, 48, 60].map((y, i) => tokenRow(r, 278, i === 2 ? 330 : 372, y, `m${i}`, "fill-fg/25").nodes);
  return (
    <g>
      <Picture x={186} y={18} w={68} h={62} seed={seed + 1} id={`${uid}p`} />
      <path d="M266 22h110a8 8 0 0 1 8 8v42a8 8 0 0 1-8 8H274l-8 6V30a8 8 0 0 1 8-8Z" className="fill-fg/6 stroke-fg/15" strokeWidth={1} />
      <rect x={278} y={26} width={36} height={6} rx={3} className="fill-brand" />
      {lines}
      <rect x={334} y={58} width={2} height={11} rx={1} className="animate-pulse fill-brand-hover" />
    </g>
  );
}

function Network({ seed }: { seed: number }) {
  const r = seeded(seed);
  const layers = [3, 4, 4, 2].map((n, li) =>
    Array.from({ length: n }, (_, i) => ({ x: 200 + li * 58, y: r1(48 + (i - (n - 1) / 2) * 18 + (r() - 0.5) * 4) })),
  );
  return (
    <g>
      {layers.slice(1).flatMap((L, li) =>
        L.flatMap((b, bi) =>
          layers[li].map((a, ai) => (
            <path key={`${li}-${ai}-${bi}`} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} strokeWidth={1} className={r() > 0.75 ? "stroke-brand/70" : "stroke-fg/12"} />
          )),
        ),
      )}
      {layers.flatMap((L, li) =>
        L.map((n, i) => (
          <circle key={`n${li}-${i}`} cx={n.x} cy={n.y} r={4} strokeWidth={1.2} className={li === layers.length - 1 && i === 0 ? "fill-brand stroke-brand-hover" : "fill-surface-2 stroke-fg/35"} />
        )),
      )}
    </g>
  );
}

export function TaskScene({ task, seed, uid }: { task: string; seed: number; uid: string }) {
  if (task.includes("image-text-to-text") || task.includes("image-to-text") || task.includes("visual-question"))
    return <ImageToText seed={seed} uid={uid} />;
  if (task.includes("keypoint") || task.includes("pose")) return <Keypoints seed={seed} />;
  if (task.includes("object-detection") || task.includes("segmentation")) return <ObjectDetection seed={seed} />;
  if (task.includes("image")) return <ImageClassification seed={seed} uid={uid} />;
  if (task.includes("speech") || task.includes("audio")) return <Speech seed={seed} />;
  if (task.includes("similarity") || task.includes("feature-extraction") || task.includes("embedding"))
    return <Embedding seed={seed} />;
  if (task.includes("classification")) return <TextClassification seed={seed} />;
  if (task.includes("generation") || task.includes("text2text") || task.includes("summarization") || task.includes("translation"))
    return <TextGeneration seed={seed} />;
  return <Network seed={seed} />;
}

/** Card banner: warm mesh glow and a fading grid behind a scene, with a label chip top-left. */
export function CoverFrame({
  seed,
  label,
  className = "h-24",
  children,
}: {
  seed: number;
  label: string;
  /** Size of the frame; the art fills it, cropped from the left on narrow frames */
  className?: string;
  children: (uid: string) => ReactNode;
}) {
  const uid = "cv" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gx = 55 + (seed % 35);
  const gy = 20 + ((seed >> 5) % 60);
  return (
    <div aria-hidden="true" className={`relative overflow-hidden rounded-lg border border-line bg-surface-2 ${className}`}>
      <svg viewBox="0 0 400 96" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 size-full">
        <defs>
          <radialGradient id={`${uid}g1`} cx={`${gx}%`} cy={`${gy}%`} r="60%">
            <stop offset="0" style={{ stopColor: "var(--color-brand)", stopOpacity: 0.32 }} />
            <stop offset="1" style={{ stopColor: "var(--color-brand)", stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id={`${uid}g2`} cx={`${110 - gx}%`} cy={`${100 - gy}%`} r="45%">
            <stop offset="0" style={{ stopColor: "var(--color-gold-400)", stopOpacity: 0.14 }} />
            <stop offset="1" style={{ stopColor: "var(--color-gold-400)", stopOpacity: 0 }} />
          </radialGradient>
          <linearGradient id={`${uid}f`} x1="0" x2="1">
            <stop offset="0.2" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.6" stopColor="#fff" stopOpacity={1} />
          </linearGradient>
          <mask id={`${uid}m`}>
            <rect width="400" height="96" fill={`url(#${uid}f)`} />
          </mask>
          <pattern id={`${uid}grid`} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M16 0H0V16" fill="none" strokeWidth={0.6} className="stroke-fg/8" />
          </pattern>
        </defs>
        <rect width="400" height="96" fill={`url(#${uid}g1)`} />
        <rect width="400" height="96" fill={`url(#${uid}g2)`} />
        <rect width="400" height="96" fill={`url(#${uid}grid)`} mask={`url(#${uid}m)`} />
        <g
          className="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          {children(uid)}
        </g>
      </svg>
      <span className="absolute left-3 top-3 rounded-md bg-ink/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-soft ring-1 ring-line backdrop-blur">
        {label}
      </span>
    </div>
  );
}
