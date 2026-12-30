import Link from "next/link";
import { GitHubIcon, Logo } from "@/components/Navbar";
import { fill } from "@/components/Rich";
import { LAB_PAGES } from "@/config/lab";
import { href, SECTION_ORDER } from "@/config/sections";
import type { SiteContent } from "@/lib/content/defaults";

const linkStyle = "inline-flex min-h-9 items-center rounded-sm text-sm text-soft transition-colors hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand";

export default function Footer({ content }: { content: SiteContent }) {
  const { site, sections } = content;
  const groups = [
    {
      title: "Catalog",
      links: SECTION_ORDER.map((key) => ({ label: sections[key].label, url: `/${href(key)}` })),
    },
    { title: "The Lab", links: LAB_PAGES.map((p) => ({ label: p.label, url: p.href })) },
    {
      title: "Resources",
      links: [
        { label: "Fine-tune lineage", url: "/#fine-tuned" },
        { label: "Leaderboard", url: "/#leaderboard" },
        { label: "Frequently asked questions", url: "/#faq" },
      ],
    },
    {
      title: "Community",
      links: [
        { label: "Explore repositories", url: "/explore" },
        { label: "People", url: "/people" },
        { label: "Create a repository", url: "/new" },
      ],
    },
  ];

  return (
    <footer className="glow-warm mt-16 border-t border-line bg-stone lg:mt-24">
      <div className="mx-auto max-w-[1400px] px-6 md:px-12">
        <div className="grid gap-9 py-10 lg:grid-cols-[minmax(15rem,1fr)_2fr] lg:gap-16 lg:py-14">
          <div>
            <Link href="/" className="inline-flex items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
              <Logo size={32} />
              <span className="display text-2xl text-fg">{site.name}</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-soft">{site.tagline}</p>
            {site.githubUrl && !/^https?:\/\/(?:www\.)?github\.com\/?$/i.test(site.githubUrl) && (
              <a href={site.githubUrl} target="_blank" rel="noopener noreferrer" className={`${linkStyle} mt-3 gap-2`}>
                <GitHubIcon className="size-4" />
                GitHub <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
          <nav aria-label="Footer navigation" className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-4">
            {groups.map(({ title, links }) => (
              <div key={title}>
                <h2 className="mb-2 text-sm font-semibold text-fg">{title}</h2>
                <ul>
                  {links.map(({ label, url }) => (
                    <li key={url}>
                      <Link href={url} prefetch={false} className={linkStyle}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line py-4">
          <p className="text-xs leading-relaxed text-muted">
            {fill(content.landing.footer.note, { name: site.name, license: site.license, author: site.author })}
          </p>
          <a href="#top" className={`${linkStyle} gap-2`}>Back to top <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </footer>
  );
}
