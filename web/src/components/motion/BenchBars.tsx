/** Ranked MMLU scores share a 0–100 scale. */
export default function BenchBars({ items }: { items: { label: string; value: number }[] }) {
  return (
    <figure className="mx-auto w-full max-w-lg">
      <figcaption className="mb-4 font-mono text-xs font-medium tracking-wide text-muted">MMLU</figcaption>
      <ol className="space-y-3">
        {items.map((item, i) => (
          <li key={item.label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5 text-sm">
            <span className="min-w-0 wrap-anywhere text-soft">{item.label}</span>
            <span className="font-mono tabular-nums text-fg">{item.value.toFixed(1)}</span>
            <span aria-hidden="true" className="col-span-full h-1.5 overflow-hidden rounded-full bg-surface-2">
              <span className={`block h-full rounded-full ${i === 0 ? "bg-brand" : "bg-brand/55"}`} style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
