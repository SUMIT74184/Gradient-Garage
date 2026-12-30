import Link from "next/link";
import SectionHeader from "@/components/SectionHeader";
import { LAB_PAGES } from "@/config/lab";

/** The Lab on the home page: one line per thing a visitor can do. */
export default function LabStrip() {
  return (
    <section id="lab" className="mx-auto mt-16 w-full max-w-[1400px] px-6 md:px-12 lg:mt-24">
      <SectionHeader eyebrow="The Lab" title="Don't take our" accent="word for it." description="Watch a model train, read what failed, re-run the scores and run the models yourself." />
      <ul className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3" data-reveal>
        {LAB_PAGES.map((p) => (
          <li key={p.href} className="bg-surface">
            <Link href={p.href} prefetch={false} className="group block h-full p-5 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none">
              <span className="font-semibold text-fg group-hover:text-brand-hover">{p.label}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">{p.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
