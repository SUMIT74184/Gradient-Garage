import type { ReactNode } from "react";
import { CoverFrame, Keypoints, hash, r1, seeded } from "@/components/CoverArt";
import type { Library } from "@/lib/types";

/* Toolkit scenes: same 400×96 canvas and right-hand layout as the checkpoint covers. */

/** Grouped bars (baseline vs. ours) under a dashed SOTA line, with a score chip. */
function Benchmarks({ seed }: { seed: number }) {
  const r = seeded(seed);
  const sota = r1(30 + r() * 8);
  const bars: ReactNode[] = [];
  for (let i = 0; i < 6; i++) {
    const x = 186 + i * 33;
    const base = r1(14 + r() * 34);
    const ours = r1(Math.min(62, base + 6 + r() * 18));
    bars.push(
      <rect key={`b${i}`} x={x} y={84 - base} width={10} height={base} rx={2} className="fill-fg/18" />,
      <rect key={`o${i}`} x={x + 12} y={84 - ours} width={10} height={ours} rx={2} className={i === 4 ? "fill-brand-hover" : "fill-brand/75"} />,
    );
  }
  return (
    <g>
      <path d="M180 84.5H388" strokeWidth={1} className="stroke-fg/20" />
      <path d={`M180 ${sota}H388`} strokeWidth={1} strokeDasharray="3 3" className="stroke-gold-300/60" />
      {bars}
      <rect x={326} y={8} width={58} height={14} rx={7} className="fill-ink/80 stroke-gold-300/50" strokeWidth={1} />
      <text x={355} y={17.8} textAnchor="middle" className="fill-gold-300 font-mono" fontSize={8}>
        ▲ {(60 + r() * 25).toFixed(1)}
      </text>
    </g>
  );
}

const HEAT = ["fill-fg/5", "fill-brand/20", "fill-brand/40", "fill-brand/65", "fill-brand-hover"];

/** Density heatmap with a dashed counting zone and flow arrows. */
function CrowdHeatmap({ seed }: { seed: number }) {
  const r = seeded(seed);
  const blobs = [0, 1, 2].map(() => ({ x: 200 + r() * 170, y: 18 + r() * 60, s: 18 + r() * 22 }));
  const cells: ReactNode[] = [];
  for (let cx = 0; cx < 20; cx++) {
    for (let cy = 0; cy < 8; cy++) {
      const x = 180 + cx * 10.4;
      const y = 8 + cy * 10.4;
      const d = blobs.reduce((s, b) => s + Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s ** 2)), 0);
      const lvl = Math.min(4, Math.floor(d * 4.2 + r() * 0.6));
      cells.push(<rect key={`${cx}-${cy}`} x={r1(x)} y={r1(y)} width={9} height={9} rx={2} className={HEAT[lvl]} />);
    }
  }
  const hot = blobs[0];
  const zx = r1(Math.min(Math.max(hot.x - 26, 182), 330));
  const zy = r1(Math.min(Math.max(hot.y - 20, 8), 46));
  return (
    <g>
      {cells}
      {[0, 1].map((i) => {
        const y = 28 + i * 34 + r() * 8;
        return (
          <path
            key={`f${i}`}
            d={`M${190 + i * 20} ${r1(y)}C${r1(250 + r() * 30)} ${r1(y - 18)} ${r1(300 + r() * 20)} ${r1(y + 16)} 372 ${r1(y - 4)}m-6-5 6 5-7 3`}
            fill="none"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-gold-300/90"
          />
        );
      })}
      <rect x={zx} y={zy} width={52} height={40} rx={3} fill="none" strokeWidth={1.2} strokeDasharray="3 2" className="stroke-fg/70" />
      <rect x={zx} y={zy - 1} width={22} height={10} rx={2} className="fill-fg/80" />
      <text x={zx + 11} y={zy + 6.4} textAnchor="middle" className="fill-ink font-mono" fontSize={7}>
        {20 + Math.floor(r() * 60)}
      </text>
    </g>
  );
}

/** Mini browser window: sidebar, KPI tiles and an area chart. */
function Dashboard({ seed, uid }: { seed: number; uid: string }) {
  const r = seeded(seed);
  const pts = Array.from({ length: 9 }, (_, i) => [244 + i * 15.5, r1(80 - (i * 2.4 + r() * 12))] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${y}`).join("");
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}a`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--color-brand)", stopOpacity: 0.45 }} />
          <stop offset="1" style={{ stopColor: "var(--color-brand)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <rect x={196} y={8} width={196} height={96} rx={7} strokeWidth={1} className="fill-ink/70 stroke-fg/15" />
      <path d="M196 20.5H392" strokeWidth={1} className="stroke-fg/10" />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={204 + i * 6} cy={14.3} r={1.8} className="fill-fg/25" />
      ))}
      <rect x={236} y={11} width={80} height={6} rx={3} className="fill-fg/8" />
      <rect x={204} y={27} width={10} height={10} rx={2.5} className="fill-brand" />
      {[44, 54, 64, 74].map((y, i) => (
        <rect key={y} x={204} y={y} width={i === 0 ? 26 : 18 + r() * 8} height={4} rx={2} className={i === 0 ? "fill-brand/60" : "fill-fg/15"} />
      ))}
      {[0, 1, 2].map((i) => (
        <g key={`k${i}`}>
          <rect x={244 + i * 46} y={27} width={40} height={20} rx={4} className="fill-fg/6" />
          <rect x={249 + i * 46} y={31} width={16} height={3} rx={1.5} className="fill-fg/25" />
          <rect x={249 + i * 46} y={38} width={r1(18 + r() * 12)} height={5} rx={2.5} className={i === 0 ? "fill-gold-300/80" : "fill-fg/40"} />
        </g>
      ))}
      <path d={`${line}L${pts[pts.length - 1][0]} 96L244 96Z`} fill={`url(#${uid}a)`} />
      <path d={line} fill="none" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" className="stroke-brand-hover" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.4} className="fill-brand-hover" />
    </g>
  );
}

const SYNTAX = ["fill-brand/80", "fill-fg/25", "fill-gold-300/70", "fill-fg/15"];

/** Editor window with line numbers and syntax-coloured token runs. */
function CodeEditor({ seed }: { seed: number }) {
  const r = seeded(seed);
  return (
    <g>
      <rect x={196} y={8} width={196} height={96} rx={7} strokeWidth={1} className="fill-ink/70 stroke-fg/15" />
      <rect x={196} y={8} width={70} height={13} rx={6} className="fill-fg/8" />
      <rect x={204} y={12.5} width={40} height={4} rx={2} className="fill-brand/70" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const y = 28 + i * 10;
        const indent = i === 0 || i === 5 ? 0 : i === 3 ? 16 : 8;
        let x = 222 + indent;
        const toks: ReactNode[] = [];
        for (let t = 0; t < 4 && x < 370; t++) {
          const w = r1(10 + r() * 26);
          toks.push(<rect key={t} x={r1(x)} y={y} width={w} height={5} rx={2.5} className={SYNTAX[t === 0 ? 0 : Math.floor(r() * 4)]} />);
          x += w + 4;
        }
        return (
          <g key={i}>
            <rect x={204} y={y} width={6} height={5} rx={1} className="fill-fg/12" />
            {toks}
          </g>
        );
      })}
      <rect x={300} y={66} width={2} height={9} rx={1} className="animate-pulse fill-brand-hover" />
    </g>
  );
}

/** Broad tags shared by many libraries; the cover label prefers something more specific. */
const GENERIC_TAGS = new Set(["computer-vision", "nlp", "ml", "machine-learning", "deep-learning", "python", "typescript"]);

function has(lib: Library, ...words: string[]) {
  const hay = [lib.id, lib.name, ...lib.tags].join(" ").toLowerCase();
  return words.some((w) => hay.includes(w));
}

/** Generated banner for a Toolkit card, picked from the library's tags. */
export default function LibraryCover({ lib, className }: { lib: Library; className?: string }) {
  const seed = hash(lib.id);
  const label = (lib.tags.find((t) => !GENERIC_TAGS.has(t)) ?? lib.tags[0] ?? lib.language).replace(/-/g, " ");
  return (
    <CoverFrame seed={seed} label={label} className={className}>
      {(uid) =>
        has(lib, "pose", "keypoint", "fitness") ? (
          <Keypoints seed={seed} />
        ) : has(lib, "eval", "benchmark", "leaderboard", "metric") ? (
          <Benchmarks seed={seed} />
        ) : has(lib, "crowd", "tracking", "density", "heatmap") ? (
          <CrowdHeatmap seed={seed} />
        ) : has(lib, "dashboard", "nextjs", "frontend", "website") ? (
          <Dashboard seed={seed} uid={uid} />
        ) : (
          <CodeEditor seed={seed} />
        )
      }
    </CoverFrame>
  );
}
