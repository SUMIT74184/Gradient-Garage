import { getSiteContent } from "@/lib/content";
import { shareCard } from "@/lib/shareCard";

/** The site's own link preview. */
export async function GET() {
  const { site } = await getSiteContent();
  return shareCard({ siteName: site.name, title: site.tagline });
}
