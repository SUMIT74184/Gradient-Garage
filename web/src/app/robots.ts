import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

/** /robots.txt: crawl the public pages, skip sign-in, account, admin and API routes. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/account", "/api/", "/auth", "/connect", "/login", "/signup", "/forgot-password", "/reset", "/verify", "/new"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
