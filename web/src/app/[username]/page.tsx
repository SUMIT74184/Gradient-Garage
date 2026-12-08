import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import Footer from "@/components/Footer";
import { MemberProvider } from "@/components/MemberProvider";
import Navbar from "@/components/Navbar";
import { ActivityOverview, ContributionTimeline } from "@/components/profile/Activity";
import ContributionCalendar from "@/components/profile/ContributionCalendar";
import Markdown from "@/components/profile/Markdown";
import PeopleList from "@/components/profile/PeopleList";
import ProfileSidebar from "@/components/profile/ProfileSidebar";
import ProfileTabs from "@/components/profile/ProfileTabs";
import { RepoCard } from "@/components/profile/RepoCard";
import RepoList from "@/components/profile/RepoList";
import { SiteContentProvider } from "@/components/SiteContentProvider";
import { EmptyState } from "@/components/ui";
import { site } from "@/config/site";
import { getSiteContent } from "@/lib/content";
import { PROFILE_TABS, USERNAME_RE, type ProfileTab, type UserProfile } from "@/lib/profile-types";
import { getFollows, getProfile, getUserRepos, getUserStars } from "@/lib/profiles";

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: `${decodeURIComponent(username)} · ${site.name}` };
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function SampleNotice({ username, previewing }: { username: string; previewing: boolean }) {
  return (
    <p role="note" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-2.5 text-sm text-gold-200">
      <span>
        <strong>Sample profile.</strong> Made-up people, shown because API_URL is unset or PROFILE_SAMPLES=1.
      </span>
      <Link href={previewing ? `/${username}` : `/${username}?preview=self`} className="ms-auto underline underline-offset-2 hover:text-gold-300">
        {previewing ? "View as a visitor" : "Preview as the owner"}
      </Link>
    </p>
  );
}

async function Overview({ profile, sample }: { profile: UserProfile; sample: boolean }) {
  // With nothing pinned, show the most-starred repos, as GitHub does
  const pinned = profile.pinned.length ? profile.pinned : (await getUserRepos(profile.username)).data.sort((a, b) => b.stars - a.stars).slice(0, 6);
  return (
    <div className="space-y-6">
      {profile.readme && (
        <section className="rounded-xl border border-line bg-surface p-5">
          <p className="mb-4 font-mono text-[11px] text-muted">
            {profile.username} / README<span className="text-muted/60">.md</span>
          </p>
          <Markdown source={profile.readme} />
        </section>
      )}
      <section aria-labelledby="pinned-h">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="pinned-h" className="text-base text-fg">
            {profile.pinned.length ? "Pinned" : "Popular repositories"}
          </h2>
          {profile.isSelf && profile.pinned.length > 0 && <span className="text-xs text-muted">Pin up to 6 from a repo&apos;s settings</span>}
        </div>
        {pinned.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {pinned.map((r) => (
              <RepoCard key={r.name} repo={r} />
            ))}
          </ul>
        ) : (
          <EmptyState>
            {profile.isSelf ? (
              <>
                You don&apos;t have any repositories yet.{" "}
                <Link href="/new" className="text-brand-hover hover:underline">
                  Create your first one
                </Link>{" "}
                or{" "}
                <Link href="/new/import" className="text-brand-hover hover:underline">
                  import one from GitHub, GitLab or Hugging Face
                </Link>
                .
              </>
            ) : (
              `${profile.username} doesn't have any public repositories yet.`
            )}
          </EmptyState>
        )}
      </section>
      <ContributionCalendar data={profile.contributions} username={profile.username} />
      <ActivityOverview breakdown={profile.contributions.breakdown} />
      <ContributionTimeline months={profile.timeline} />
      {sample && <p className="text-xs text-muted">Contribution numbers on sample profiles are generated.</p>}
    </div>
  );
}

async function TabBody({ tab, profile, sample }: { tab: ProfileTab; profile: UserProfile; sample: boolean }) {
  switch (tab) {
    case "overview":
      return <Overview profile={profile} sample={sample} />;
    case "repositories": {
      const { data } = await getUserRepos(profile.username);
      if (!profile.isSelf || sample) {
        return <RepoList repos={data} sample={sample} empty={`${profile.username} doesn't have any public repositories yet.`} />;
      }
      return (
        <RepoList
          repos={data}
          actions={
            <div className="ms-auto flex gap-2">
              <Link href="/new/import" className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm font-medium text-fg transition hover:bg-fg/10">
                Import
              </Link>
              <Link href="/new" className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg transition hover:bg-brand-hover">
                New
              </Link>
            </div>
          }
          empty={
            <>
              You don&apos;t have any repositories yet.{" "}
              <Link href="/new" className="text-brand-hover hover:underline">
                Create one
              </Link>{" "}
              or{" "}
              <Link href="/new/import" className="text-brand-hover hover:underline">
                import one
              </Link>
              .
            </>
          }
        />
      );
    }
    case "stars": {
      const { data } = await getUserStars(profile.username, !!profile.isSelf);
      if (!data) return <EmptyState>{profile.username}&apos;s stars aren&apos;t public yet.</EmptyState>;
      return <RepoList repos={data} sample={sample} showOwner empty={`${profile.username} hasn't starred any repositories yet.`} />;
    }
    case "followers":
    case "following": {
      const { data } = await getFollows(profile.username, tab);
      if (!data) return <EmptyState>Following people isn&apos;t available yet.</EmptyState>;
      return (
        <section>
          <h2 className="display text-xl text-fg">
            {tab === "followers" ? "Followers" : "Following"} <span className="text-base text-muted">· {data.length}</span>
          </h2>
          <PeopleList
            people={data}
            sample={sample}
            empty={tab === "followers" ? `Nobody follows ${profile.username} yet.` : `${profile.username} isn't following anybody yet.`}
          />
        </section>
      );
    }
  }
}

async function Profile({ params, searchParams }: PageProps<"/[username]">) {
  const [{ username: raw }, sp] = await Promise.all([params, searchParams]);
  const username = decodeURIComponent(raw);
  if (!USERNAME_RE.test(username.toLowerCase())) notFound();
  const tabParam = one(sp.tab);
  if (username !== username.toLowerCase()) redirect(`/${username.toLowerCase()}${tabParam ? `?tab=${encodeURIComponent(tabParam)}` : ""}`);

  const tab: ProfileTab = PROFILE_TABS.includes(tabParam as ProfileTab) ? (tabParam as ProfileTab) : "overview";
  const yearNum = Number(one(sp.year));
  const year = Number.isInteger(yearNum) && yearNum > 2000 && yearNum < 3000 ? yearNum : undefined;

  const { data: found, sample } = await getProfile(username, year);
  if (!found) notFound();
  const previewing = sample && one(sp.preview) === "self";
  const profile = previewing ? { ...found, isSelf: true } : found;

  return (
    <>
      {sample && <SampleNotice username={profile.username} previewing={previewing} />}
      <div className="flex flex-col gap-6 md:flex-row lg:gap-8">
        <ProfileSidebar profile={profile} sample={sample} />
        <div className="min-w-0 flex-1">
          <div className="sticky top-14 z-30 -mx-1 mb-5 border-b border-line bg-ink/85 px-1 backdrop-blur-lg">
            <ProfileTabs username={profile.username} active={tab} repos={profile.repos} stars={sample || profile.isSelf || profile.stars ? profile.stars : null} />
          </div>
          <TabBody tab={tab} profile={profile} sample={sample} />
        </div>
      </div>
    </>
  );
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-6 md:flex-row lg:gap-8" aria-busy="true" aria-label="Loading profile">
      <div className="w-full space-y-4 md:w-[256px] lg:w-[296px]">
        <div className="aspect-square w-[88px] animate-pulse rounded-full bg-fg/5 md:w-[176px] lg:w-[200px]" />
        <div className="h-6 w-2/3 animate-pulse rounded bg-fg/5" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-fg/5" />
        <div className="h-8 animate-pulse rounded-lg bg-fg/5" />
      </div>
      <div className="flex-1 space-y-6">
        <div className="h-11 animate-pulse rounded bg-fg/5" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-fg/5" />
          ))}
        </div>
        <div className="h-40 animate-pulse rounded-xl bg-fg/5" />
      </div>
    </div>
  );
}

export default async function ProfilePage(props: PageProps<"/[username]">) {
  const content = await getSiteContent();
  return (
    <SiteContentProvider value={content}>
      <MemberProvider>
        {/* Navbar reads the current path (request data), so it streams in its own boundary */}
        <Suspense fallback={<div className="h-14 border-b border-line" />}>
          <Navbar />
        </Suspense>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 text-sm md:px-6 lg:px-8">
          <Suspense fallback={<Skeleton />}>
            <Profile {...props} />
          </Suspense>
        </main>
        <Footer content={content} />
      </MemberProvider>
    </SiteContentProvider>
  );
}
