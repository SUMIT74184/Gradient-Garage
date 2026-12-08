/** Show the parent checkpoint and its immediate descendants. */
export default function LineageTree({ base, branches }: { base: string; branches: string[] }) {
  const ownerEnd = base.lastIndexOf("/") + 1;
  return (
    <figure aria-label="Model lineage" className="mx-auto w-full max-w-sm font-mono text-xs">
      <figcaption className="flex flex-wrap items-baseline gap-x-2 rounded-lg border border-brand/35 bg-brand/8 px-3 py-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-hover">Base</span>
        <span className="min-w-0 wrap-anywhere text-fg"><span className="text-muted">{base.slice(0, ownerEnd)}</span>{base.slice(ownerEnd)}</span>
      </figcaption>
      <ul aria-label="Fine-tunes" className="ml-5">
        {branches.slice(0, 3).map((id) => (
          <li key={id} className="relative pl-6 pt-2.5 before:absolute before:inset-y-0 before:left-0 before:border-l before:border-brand/45 after:absolute after:bottom-4 after:left-0 after:w-6 after:border-b after:border-brand/45 last:before:bottom-4">
            <span className="block w-fit max-w-full wrap-anywhere rounded-md border border-line bg-surface-2 px-3 py-1.5 leading-5 text-soft" title={id}>
              {id.slice(id.lastIndexOf("/") + 1)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
