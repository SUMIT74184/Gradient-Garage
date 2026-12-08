import { Suspense } from "react";
import Footer from "@/components/Footer";
import { MemberProvider } from "@/components/MemberProvider";
import Navbar from "@/components/Navbar";
import { SiteContentProvider } from "@/components/SiteContentProvider";
import { getSiteContent } from "@/lib/content";
import "./repos.css";

/** Explore, new repo, profiles and repo pages: the site header and footer around a streamed body
 * (the pages read the URL and the session, so they render per request inside Suspense). */
export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const content = await getSiteContent();
  return (
    <SiteContentProvider value={content}>
      <MemberProvider>
        {/* Navbar reads the current path (request data on these dynamic routes) */}
        <Suspense fallback={<div className="h-14 border-b border-line" />}>
          <Navbar />
        </Suspense>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 md:px-8">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </main>
        <Footer content={content} />
      </MemberProvider>
    </SiteContentProvider>
  );
}

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true">
      <div className="h-7 w-72 rounded bg-fg/10" />
      <div className="h-4 w-96 max-w-full rounded bg-fg/5" />
      <div className="h-64 rounded-xl bg-fg/5" />
    </div>
  );
}
