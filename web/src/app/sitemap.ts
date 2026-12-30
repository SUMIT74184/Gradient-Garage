import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { api, API_URL } from "@/lib/api";
import { LAB_PAGES } from "@/config/lab";
import { getHub } from "@/lib/hub";
import { itemHref } from "@/lib/itemRoutes";
import type { RepoList } from "@/lib/repos-shared";
import { SITE_URL } from "@/lib/siteUrl";
import type { Selection } from "@/lib/types";

type ItemType = Selection["type"];

const date = (s?: string | null) => (s ? new Date(s) : undefined);

/** Public repos (newest pushes first), a few pages at most. Cached; a failure throws and isn't cached. */
async function publicRepos() {
  "use cache";
  cacheLife("hours");
  const out: RepoList["items"] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await api<RepoList>(`/repos?sort=updated&page_size=100&page=${page}`);
    out.push(...res.items);
    if (page * 100 >= res.total) break;
  }
  return out;
}

/** /sitemap.xml: the home page, every checkpoint/app/dataset/library page, public repos and their owners. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/explore`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/people`, changeFrequency: "weekly", priority: 0.4 },
    { url: `${SITE_URL}/lab`, changeFrequency: "daily", priority: 0.8 },
    ...LAB_PAGES.map((p) => ({ url: SITE_URL + p.href, changeFrequency: "daily" as const, priority: 0.7 })),
  ];

  try {
    const hub = await getHub();
    const groups: [ItemType, { id: string; updatedAt?: string }[], number][] = [
      ["model", hub.models, 0.9],
      ["library", hub.libraries, 0.8],
      ["dataset", hub.datasets, 0.7],
      ["demo", hub.demos, 0.7],
    ];
    for (const [type, items, priority] of groups) {
      for (const item of items) {
        entries.push({ url: SITE_URL + itemHref(type, item.id), lastModified: date(item.updatedAt), changeFrequency: "weekly", priority });
      }
    }
  } catch {
    // Content API unreachable: still serve the rest
  }

  if (API_URL) {
    try {
      const repos = await publicRepos();
      const owners = new Map<string, Date | undefined>();
      for (const r of repos) {
        const changed = date(r.pushedAt ?? r.updatedAt);
        entries.push({ url: `${SITE_URL}/${r.owner.username}/${r.name}`, lastModified: changed, changeFrequency: "weekly", priority: 0.5 });
        const seen = owners.get(r.owner.username);
        if (!owners.has(r.owner.username) || (changed && (!seen || changed > seen))) owners.set(r.owner.username, changed);
      }
      for (const [username, lastModified] of owners) {
        entries.push({ url: `${SITE_URL}/${username}`, lastModified, changeFrequency: "weekly", priority: 0.4 });
      }
    } catch {
      // Repos API unreachable: item pages are still listed
    }
  }

  return entries;
}
