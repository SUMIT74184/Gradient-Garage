import Link from "next/link";
import { EmptyState } from "@/components/ui";
import { formatCompact } from "@/lib/format";
import type { PersonSummary } from "@/lib/profile-types";
import Avatar from "./Avatar";
import FollowButton from "./FollowButton";
import { BuildingIcon, PinIcon } from "./icons";

/** Rows of people with a Follow button: the followers/following tabs and /people. */
export default function PeopleList({ people, sample, empty }: { people: PersonSummary[]; sample: boolean; empty: string }) {
  if (!people.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {people.map((p) => (
        <li key={p.username} className="flex items-start gap-4 py-4">
          <Link href={`/${p.username}`} aria-hidden="true" tabIndex={-1}>
            <Avatar username={p.username} name={p.name} url={p.avatarUrl} size={40} />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/${p.username}`} className="group inline-flex flex-wrap items-baseline gap-x-2">
              {p.name && <span className="font-semibold text-fg group-hover:text-brand-hover">{p.name}</span>}
              <span className={p.name ? "text-sm text-muted" : "font-semibold text-fg group-hover:text-brand-hover"}>{p.username}</span>
            </Link>
            {p.bio && <p className="mt-1 line-clamp-2 text-sm text-soft">{p.bio}</p>}
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              {p.company && (
                <span className="inline-flex items-center gap-1">
                  <BuildingIcon className="size-3.5" />
                  {p.company}
                </span>
              )}
              {p.location && (
                <span className="inline-flex items-center gap-1">
                  <PinIcon className="size-3.5" />
                  {p.location}
                </span>
              )}
              <span>
                <strong className="text-soft">{formatCompact(p.followers)}</strong> followers
              </span>
              <span>
                <strong className="text-soft">{p.repos}</strong> repositories
              </span>
            </p>
          </div>
          <FollowButton username={p.username} initial={!!p.isFollowing} sample={sample} className="shrink-0" />
        </li>
      ))}
    </ul>
  );
}
