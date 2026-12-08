export default function SectionHeader({
  eyebrow,
  title,
  accent,
  description,
}: {
  eyebrow: string;
  title: string;
  /** Trailing words rendered in the brand color */
  accent?: string;
  description?: string;
}) {
  return (
    <div className="text-center" data-reveal>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted">
        <span className="text-brand">{"//"}</span> {eyebrow}
      </p>
      <h2 className="display mt-2 text-2xl tracking-tight md:text-3xl">
        {title} {accent && <span className="text-brand">{accent}</span>}
      </h2>
      {description && <p className="mx-auto mt-2 max-w-xl text-sm text-muted">{description}</p>}
    </div>
  );
}
