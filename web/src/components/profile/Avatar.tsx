/** Round avatar: the uploaded picture, or initials on a colour picked from the username. */
const HUES = [24, 36, 200, 160, 280, 340, 120, 210];

export default function Avatar({
  username,
  name,
  url,
  size = 40,
  fluid = false,
  className = "",
}: {
  username: string;
  name?: string;
  url?: string | null;
  size?: number;
  /** Fill the parent's width (square) instead of a fixed size; `size` still sets the initials' scale. */
  fluid?: boolean;
  className?: string;
}) {
  const label = (name || username).trim();
  const initials = label.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  let h = 0;
  for (const c of username) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = HUES[h % HUES.length];
  const style = fluid ? {} : { width: size, height: size };
  if (fluid) className = `aspect-square w-full h-auto ${className}`;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- user-supplied avatar from any host
    return <img src={url} alt="" style={style} className={`shrink-0 rounded-full border border-line object-cover ${className}`} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{
        ...style,
        fontSize: size * 0.38,
        background: `linear-gradient(135deg, hsl(${hue} 55% 34%), hsl(${(hue + 30) % 360} 60% 22%))`,
      }}
      className={`display inline-grid shrink-0 place-items-center rounded-full border border-line font-semibold text-fg/90 ${className}`}
    >
      {initials}
    </span>
  );
}
