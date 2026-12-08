/** The site's public origin for absolute links (sitemap, robots), from APP_URL. No request headers,
 * so it is safe inside cached functions. */
export const SITE_URL = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
