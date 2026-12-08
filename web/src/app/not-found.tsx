import type { Metadata } from "next";
import { Suspense } from "react";
import Footer from "@/components/Footer";
import { MemberProvider } from "@/components/MemberProvider";
import Navbar from "@/components/Navbar";
import NotFoundBody from "@/components/NotFoundBody";
import { SiteContentProvider } from "@/components/SiteContentProvider";
import { getSiteContent } from "@/lib/content";

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getSiteContent();
  return { title: `Page not found · ${site.name}` };
}

/** The 404 page, for unknown URLs and for notFound() anywhere: the site header and footer around it. */
export default async function NotFound() {
  const content = await getSiteContent();
  return (
    <SiteContentProvider value={content}>
      <MemberProvider>
        <Suspense fallback={<div className="h-14 border-b border-line" />}>
          <Navbar />
        </Suspense>
        <main className="mx-auto flex w-full max-w-[1280px] flex-1 items-center px-4 py-16 md:px-8">
          <Suspense>
            <NotFoundBody />
          </Suspense>
        </main>
        <Footer content={content} />
      </MemberProvider>
    </SiteContentProvider>
  );
}
