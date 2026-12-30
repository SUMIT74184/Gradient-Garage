import type { Metadata } from "next";
import { IBM_Plex_Mono, Source_Sans_3 } from "next/font/google";
import { WakeApi } from "@/components/WakeApi";
import { APPEARANCE_BOOT_SCRIPT } from "@/lib/appearance";
import { getSiteContent } from "@/lib/content";
import { SITE_URL } from "@/lib/siteUrl";
import "./globals.css";

// The same pairing Hugging Face uses: Source Sans for text and headings, IBM Plex Mono for code
const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getSiteContent();
  return {
    metadataBase: new URL(SITE_URL),
    title: site.name,
    description: site.tagline,
    openGraph: { title: site.name, description: site.tagline, siteName: site.name, type: "website", images: [{ url: "/og", width: 1200, height: 630, alt: site.name }] },
    twitter: { card: "summary_large_image", images: ["/og"] },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sourceSans.variable} ${plexMono.variable} h-full antialiased`}
      // The appearance script below sets inline CSS variables on <html> before React hydrates
      suppressHydrationWarning
    >
      <head>
        {/* Applies the visitor's saved theme before first paint, so there is no flash of the default colours */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <WakeApi />
      </body>
    </html>
  );
}
