import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Footer from "@/components/Footer";
import { MemberProvider } from "@/components/MemberProvider";
import Navbar from "@/components/Navbar";
import PeopleList from "@/components/profile/PeopleList";
import { SiteContentProvider } from "@/components/SiteContentProvider";
import { site } from "@/config/site";
import { getSiteContent } from "@/lib/content";
import { searchPeople } from "@/lib/profiles";

export const metadata: Metadata = { title: `People · ${site.name}` };

const SORTS = { followers: "Most followed", repos: "Most repositories", name: "Name" } as const;

async function Results({ searchParams }: { searchParams: PageProps<"/people">["searchParams"] }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.slice(0, 100) ?? "";
  const sortParam = Array.isArray(sp.sort) ? sp.sort[0] : sp.sort;
  const sort = sortParam && sortParam in SORTS ? (sortParam as keyof typeof SORTS) : "followers";
  const { data, sample } = await searchPeople(q, sort);
  const qs = (s: string) => `/people?${new URLSearchParams({ ...(q ? { q } : {}), sort: s })}`;
  return (
    <>
      <form action="/people" className="mt-6 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search by name, username, bio or location"
          aria-label="Search people"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60"
        />
        <input type="hidden" name="sort" value={sort} />
        <button className="rounded-lg bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover">Search</button>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 text-sm">
        <p className="text-muted">
          {data.total.toLocaleString("en-US")} {data.total === 1 ? "person" : "people"}
          {q && (
            <>
              {" "}
              matching <strong className="text-fg">“{q}”</strong> ·{" "}
              <Link href="/people" className="text-brand-hover hover:underline">
                clear
              </Link>
            </>
          )}
          {sample && <span className="ms-2 rounded-full bg-gold-400/15 px-2 py-px text-xs text-gold-300">sample data</span>}
        </p>
        <nav aria-label="Sort" className="flex gap-1">
          {Object.entries(SORTS).map(([k, v]) => (
            <Link
              key={k}
              href={qs(k)}
              aria-current={k === sort ? "true" : undefined}
              className={`rounded-full px-3 py-1 text-xs ${k === sort ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}
            >
              {v}
            </Link>
          ))}
        </nav>
      </div>
      <PeopleList people={data.items} sample={sample} empty={q ? "Nobody matches that search." : "No one has a profile yet."} />
    </>
  );
}

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const content = await getSiteContent();
  return (
    <SiteContentProvider value={content}>
      <MemberProvider>
        <Navbar />
        <main className="mx-auto w-full max-w-[900px] flex-1 px-6 py-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brand">Community</p>
          <h1 className="display mt-1 text-3xl text-fg md:text-4xl">People</h1>
          <p className="mt-2 text-sm text-muted">Find the people behind the models, datasets and code here, and follow their work.</p>
          <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-2xl bg-fg/5" />}>
            <Results searchParams={searchParams} />
          </Suspense>
        </main>
        <Footer content={content} />
      </MemberProvider>
    </SiteContentProvider>
  );
}
