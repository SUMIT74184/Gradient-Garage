import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, FindingTag, LabHeader, Loading, Offline } from "@/components/lab/ui";
import { formatDate } from "@/lib/format";
import { itemHref } from "@/lib/itemRoutes";
import { getFindings } from "@/lib/lab";

export const metadata: Metadata = {
  title: "Failure log",
  description: "What didn't work, and why, across every training run. Searchable.",
  alternates: { canonical: "/lab/failures" },
};

const RESULTS = { failed: "Didn't work", worked: "Worked", note: "Notes", all: "Everything" } as const;
type Result = keyof typeof RESULTS;

async function Log({ searchParams }: Pick<PageProps<"/lab/failures">, "searchParams">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 200) : "";
  const model = typeof sp.model === "string" ? sp.model.slice(0, 200) : "";
  const result: Result = typeof sp.show === "string" && sp.show in RESULTS ? (sp.show as Result) : "failed";
  const data = await getFindings({ q, model, result }).catch(() => null);
  const link = (show: Result) => {
    const p = new URLSearchParams(Object.entries({ q, model, show: show === "failed" ? "" : show }).filter(([, v]) => v));
    return p.size ? `/lab/failures?${p}` : "/lab/failures";
  };
  const field = "rounded-lg border border-line bg-ink/60 px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60";

  return (
    <div className="space-y-6">
      {!data ? (
        <Offline what="The failure log" />
      ) : (
        <>
          <form action="/lab/failures" className="flex flex-wrap items-center gap-3">
            <input name="q" defaultValue={q} placeholder="Search, for example: learning rate" aria-label="Search the log" className={`min-w-56 flex-1 ${field}`} />
            <select name="model" defaultValue={model} aria-label="Checkpoint" className={field}>
              <option value="">All checkpoints</option>
              {data.models.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name}
                </option>
              ))}
            </select>
            {result !== "failed" && <input type="hidden" name="show" value={result} />}
            <button type="submit" className="rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg hover:bg-fg/10">
              Search
            </button>
          </form>
          <nav aria-label="Result" className="flex flex-wrap gap-2">
            {(Object.keys(RESULTS) as Result[]).map((r) => (
              <Link
                key={r}
                href={link(r)}
                aria-current={r === result ? "true" : undefined}
                className={`rounded-full border px-3 py-1 text-sm transition ${r === result ? "border-brand/60 bg-brand/10 text-brand-hover" : "border-line text-soft hover:border-line-strong hover:text-fg"}`}
              >
                {RESULTS[r]}
              </Link>
            ))}
          </nav>
          {data.items.length ? (
            <ol className="divide-y divide-line border-y border-line">
              {data.items.map((f) => (
                <li key={f.id} className={`grid gap-x-6 gap-y-2 py-5 ${result === "all" ? "sm:grid-cols-[7.5rem_minmax(0,1fr)]" : ""}`}>
                  {result === "all" && (
                    <div>
                      <FindingTag kind={f.result} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="max-w-3xl wrap-anywhere text-base leading-relaxed text-fg">{f.text}</p>
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                      {f.run && (
                        <Link href={`/lab/live/${f.run.slug}`} className="text-soft hover:text-brand-hover hover:underline">
                          {f.run.title}
                        </Link>
                      )}
                      {f.model && !f.run && (
                        <Link href={`${itemHref("model", f.model.slug)}#training`} className="text-soft hover:text-brand-hover hover:underline">
                          {f.model.name}
                        </Link>
                      )}
                      {f.step !== null && <span className="tabular-nums">step {f.step.toLocaleString("en-US")}</span>}
                      {f.at && <span>{formatDate(f.at)}</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <Empty title="Nothing matches">
              {q || model ? (
                <Link href={link(result).split("?")[0]} className="text-brand-hover hover:underline">
                  Clear the search
                </Link>
              ) : (
                "Findings appear here as training runs log them."
              )}
            </Empty>
          )}
        </>
      )}
    </div>
  );
}

export default function FailuresPage({ searchParams }: PageProps<"/lab/failures">) {
  return (
    <div className="space-y-6">
      <LabHeader title="Failure log">Every dead end from our training runs, with the numbers. Search it before you spend a day repeating one.</LabHeader>
      <Suspense fallback={<Loading />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
