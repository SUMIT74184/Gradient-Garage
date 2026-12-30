import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import BlindTest from "@/components/lab/BlindTest";
import { LabHeader, Loading, Offline, Panel } from "@/components/lab/ui";
import { getHub } from "@/lib/hub";
import { itemHref } from "@/lib/itemRoutes";
import { getBlindResults } from "@/lib/lab";
import type { BlindResult } from "@/lib/lab-types";

export const metadata: Metadata = {
  title: "Did the fine-tune help? A blind test",
  description: "Compare a base model with its fine-tune without knowing which is which.",
  alternates: { canonical: "/lab/blind-test" },
};

async function Test() {
  await connection();
  const [hub, results] = await Promise.all([getHub(), getBlindResults().catch(() => null)]);
  const names = Object.fromEntries(hub.models.map((m) => [m.id, m.name]));
  return (
    <div className="space-y-8">
      {!results ? (
        <Offline what="The blind test" />
      ) : (
        <>
          <BlindTest names={names} />
          {results.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold text-fg">Results so far</h2>
              <div className="space-y-4">
                {results.map((r) => (
                  <Result key={r.baseSlug + r.tunedSlug} r={r} names={names} />
                ))}
              </div>
            </section>
          )}
          <p className="max-w-3xl text-sm leading-relaxed text-muted">
            Outputs were generated once with a fixed random seed and nobody picked them by hand. Each visitor gets one vote per pair, and the order is random. We store a random id for your browser, not who you are.
          </p>
        </>
      )}
    </div>
  );
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

function Result({ r, names }: { r: BlindResult; names: Record<string, string> }) {
  const title = (
    <>
      <Link href={itemHref("model", r.tunedSlug)} className="hover:text-brand-hover">
        {names[r.tunedSlug] ?? r.tunedSlug}
      </Link>{" "}
      <span className="font-normal text-muted">against its base, {names[r.baseSlug] ?? r.baseSlug}</span>
    </>
  );
  if (r.share === null || r.low === null || r.high === null)
    return (
      <Panel title={title} aside={`${r.votes} ${r.votes === 1 ? "vote" : "votes"} on ${r.pairs} pairs`}>
        <p className="text-sm text-soft">Percentages appear after {r.needed} votes that pick a side. With fewer, they&apos;d mostly be luck.</p>
      </Panel>
    );
  const verdict = r.low > 0.5 ? "People prefer the fine-tune." : r.high < 0.5 ? "People prefer the base model." : "Too close to call so far.";
  return (
    <Panel title={title} aside={`${r.votes} votes on ${r.pairs} pairs`}>
      <p className="text-soft">
        <span className="text-3xl font-semibold tabular-nums text-fg">{pct(r.share)}</span> of deciding votes went to the fine-tune. {verdict}
      </p>
      {/* The bar is the likely range, the dot the measured share, the line an even split */}
      <div className="relative mt-5 h-6" role="img" aria-label={`Likely range ${pct(r.low)} to ${pct(r.high)}`}>
        <div className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-fg/40" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand/50" style={{ left: `${r.low * 100}%`, width: `${(r.high - r.low) * 100}%` }} />
        <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-surface" style={{ left: `${r.share * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>All base</span>
        <span>Even</span>
        <span>All fine-tune</span>
      </div>
      <p className="mt-3 text-sm tabular-nums text-muted">
        Fine-tune {r.tuned}, base {r.base}, can&apos;t tell {r.tie}. The true share is likely between {pct(r.low)} and {pct(r.high)}.
      </p>
    </Panel>
  );
}

export default function BlindTestPage() {
  return (
    <div className="space-y-8">
      <LabHeader title="Did the fine-tune help?">A better benchmark score doesn&apos;t always mean better output. Judge it yourself, without knowing which model wrote what.</LabHeader>
      <Suspense fallback={<Loading />}>
        <Test />
      </Suspense>
    </div>
  );
}
