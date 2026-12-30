import { ImageResponse } from "next/og";

type Line = { label: string; points: [number, number][] };
/** Same order and colours as components/model/LineChart.tsx (a client module, so its constant can't be read here). */
const COLORS = ["#e76624", "#338ced", "#00a888"];
const HEADERS = { "Cache-Control": "public, max-age=600, s-maxage=3600" };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function Mark() {
  return (
    <svg width="52" height="52" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="7" fill="#f07a2a" />
      <path d="M7 6.5C8.5 18 12 23.5 17.5 23.5C21.5 23.5 24 21.5 25.5 18" fill="none" stroke="#1a0d03" strokeWidth="2.75" strokeLinecap="round" />
      <circle cx="17.5" cy="18.4" r="3" fill="#1a0d03" />
    </svg>
  );
}

function Chart({ lines }: { lines: Line[] }) {
  const [w, h] = [500, 250];
  const all = lines.flatMap((l) => l.points);
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const at = ([x, y]: [number, number]) => `${(((x - x0) / (x1 - x0 || 1)) * (w - 12) + 6).toFixed(1)} ${(h - 6 - ((y - y0) / (y1 - y0 || 1)) * (h - 12)).toFixed(1)}`;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: w }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <path d={`M0 ${h - 1}H${w}`} stroke="#3a3a3f" strokeWidth="2" />
        {lines.map((l, i) => (
          <path key={l.label} d={l.points.map((p, k) => `${k ? "L" : "M"}${at(p)}`).join("")} fill="none" stroke={COLORS[i]} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
        ))}
      </svg>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: 14, fontSize: 20, color: "#b4b4ba" }}>
        {lines.map((l, i) => (
          <div key={l.label} style={{ display: "flex", alignItems: "center", marginRight: 26 }}>
            <div style={{ display: "flex", width: 24, height: 5, borderRadius: 3, background: COLORS[i], marginRight: 10 }} />
            {clip(l.label, 26)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A 1200×630 link preview: what it is, its score and its loss curve. Nothing is drawn that wasn't measured. */
export function shareCard({
  siteName,
  title,
  subtitle,
  text,
  scores = [],
  status,
  lines = [],
}: {
  siteName: string;
  title: string;
  subtitle?: string;
  text?: string;
  scores?: { value: string; label: string }[];
  status?: string;
  lines?: Line[];
}) {
  const drawn = lines.filter((l) => l.points.length > 1).slice(0, 3);
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 64, background: "#0e0e10", color: "#ededee" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Mark />
          <div style={{ display: "flex", marginLeft: 18, fontSize: 32, fontWeight: 600 }}>{siteName}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", width: drawn.length ? 530 : 1040 }}>
            <div style={{ display: "flex", fontSize: title.length > 18 && drawn.length ? 50 : drawn.length ? 60 : 66, fontWeight: 700, lineHeight: 1.1 }}>{clip(title, 80)}</div>
            {subtitle && <div style={{ display: "flex", marginTop: 14, fontSize: 24, color: "#8e8e94" }}>{clip(subtitle, 60)}</div>}
            {text && <div style={{ display: "flex", marginTop: 22, fontSize: 28, lineHeight: 1.4, color: "#cacacd" }}>{clip(text, drawn.length ? 130 : 220)}</div>}
          </div>
          {drawn.length > 0 && <Chart lines={drawn} />}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", minHeight: 84 }}>
          {status && <div style={{ display: "flex", fontSize: 30, color: "#ffd989" }}>{status}</div>}
          {scores.slice(0, 3).map((s) => (
            <div key={s.label} style={{ display: "flex", flexDirection: "column", marginRight: 64 }}>
              <div style={{ display: "flex", fontSize: 50, fontWeight: 700 }}>{s.value}</div>
              <div style={{ display: "flex", fontSize: 24, color: "#8e8e94" }}>{clip(s.label, 44)}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: HEADERS },
  );
}
