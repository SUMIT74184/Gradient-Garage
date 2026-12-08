/** "Activity overview" and the month-by-month "Contribution activity" under the calendar. */
import Link from "next/link";
import { LanguageDot } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { Contributions, TimelineEvent, TimelineMonth } from "@/lib/profile-types";
import { CalendarIcon, RepoIcon, StarIcon } from "./icons";
import { KIND_LABEL } from "./RepoCard";

export function ActivityOverview({ breakdown }: { breakdown: Contributions["breakdown"] }) {
  const rows = [
    ["Commits", breakdown.commits],
    ["New repositories", breakdown.repos],
    ["Stars given", breakdown.stars],
    ["Reviews", breakdown.reviews],
  ] as const;
  return (
    <section aria-labelledby="overview-h" className="rounded-xl border border-line bg-surface p-4">
      <h2 id="overview-h" className="text-sm font-semibold text-fg">
        Activity overview
      </h2>
      <p className="mt-0.5 text-xs text-muted">Share of this period&apos;s contributions</p>
      <dl className="mt-4 space-y-3">
        {rows.map(([label, pct]) => (
          <div key={label} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-sm">
            <dt className="text-soft">{label}</dt>
            <dd className="h-2 overflow-hidden rounded-full bg-fg/5" aria-hidden="true">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(pct, pct ? 2 : 0)}%` }} />
            </dd>
            <dd className="text-end tabular-nums text-muted">{pct}%</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const repoHref = (full: string) => `/${full}`;

function Event({ e }: { e: TimelineEvent }) {
  const icon = "grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface-2 text-muted";
  switch (e.type) {
    case "commits": {
      const max = Math.max(...e.repos.map((r) => r.count));
      return (
        <li className="flex gap-3">
          <span className={icon}>
            <RepoIcon />
          </span>
          <details className="group min-w-0 flex-1" open>
            <summary className="cursor-pointer list-none py-1.5 text-sm text-fg marker:hidden">
              Created {e.total} commit{e.total === 1 ? "" : "s"} in {e.repos.length} repositor{e.repos.length === 1 ? "y" : "ies"}
              <span className="ms-2 text-xs text-muted group-open:hidden">Show</span>
            </summary>
            <ul className="mt-1 space-y-2">
              {e.repos.map((r) => (
                <li key={r.name} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-3 text-sm">
                  <Link href={repoHref(r.name)} className="truncate text-brand-hover hover:underline">
                    {r.name}
                  </Link>
                  <span className="h-1.5 rounded-full bg-fg/5" aria-hidden="true">
                    <span className="block h-full rounded-full bg-brand/70" style={{ width: `${(r.count / max) * 100}%` }} />
                  </span>
                  <span className="text-xs tabular-nums text-muted">{r.count} commits</span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      );
    }
    case "created":
      return (
        <li className="flex gap-3">
          <span className={icon}>
            <RepoIcon />
          </span>
          <div className="min-w-0 flex-1 py-1.5">
            <p className="text-sm text-fg">
              Created {e.repos.length} repositor{e.repos.length === 1 ? "y" : "ies"}
            </p>
            <ul className="mt-2 space-y-1.5">
              {e.repos.map((r) => (
                <li key={r.name} className="flex flex-wrap items-center gap-x-3 text-sm">
                  <Link href={repoHref(r.name)} className="text-brand-hover hover:underline">
                    {r.name}
                  </Link>
                  <span className="text-xs text-muted">{KIND_LABEL[r.kind]}</span>
                  {r.language && <LanguageDot language={r.language} />}
                  <span className="ms-auto text-xs text-muted">{formatDate(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        </li>
      );
    case "starred":
      return (
        <li className="flex gap-3">
          <span className={icon}>
            <StarIcon />
          </span>
          <p className="py-1.5 text-sm text-fg">
            Starred{" "}
            {e.repos.map((r, i) => (
              <span key={r.fullName}>
                {i > 0 && ", "}
                <Link href={repoHref(r.fullName)} className="text-brand-hover hover:underline">
                  {r.fullName}
                </Link>
              </span>
            ))}
          </p>
        </li>
      );
    case "joined":
      return (
        <li className="flex gap-3">
          <span className={icon}>
            <CalendarIcon />
          </span>
          <p className="py-1.5 text-sm text-fg">Joined on {formatDate(e.date)}</p>
        </li>
      );
  }
}

export function ContributionTimeline({ months }: { months: TimelineMonth[] }) {
  return (
    <section aria-labelledby="timeline-h">
      <h2 id="timeline-h" className="mb-3 text-base text-fg">
        Contribution activity
      </h2>
      {months.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">No activity in this period.</p>
      ) : (
        <ol className="space-y-6">
          {months.map((m) => (
            <li key={m.month}>
              <h3 className="flex items-center gap-3 text-xs font-semibold text-fg">
                {monthName(m.month)}
                <span className="h-px flex-1 bg-line" />
              </h3>
              <ul className="ms-1 mt-3 space-y-3 border-s border-line ps-4">
                {m.events.map((e, i) => (
                  <Event key={i} e={e} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
