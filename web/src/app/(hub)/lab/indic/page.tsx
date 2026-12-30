import type { Metadata } from "next";
import Link from "next/link";
import { LabHeader } from "@/components/lab/ui";
import { HINDI, LANGUAGES, VISTAAR, type AsrRow } from "@/data/indicAsr";
import { getHub } from "@/lib/hub";
import { itemHref } from "@/lib/itemRoutes";
import { isPreview } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Indian-language leaderboard",
  description: "Speech recognition error rates for Hindi and 11 more Indian languages, with sources.",
  alternates: { canonical: "/lab/indic" },
};

const out = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noreferrer" className="text-brand-hover hover:underline">
    {text} ↗
  </a>
);

export default async function IndicPage() {
  const { models } = await getHub();
  const ours = models.filter((m) => m.task === "automatic-speech-recognition" && isPreview(m));
  return (
    <div className="space-y-10">
      <LabHeader title="Indian-language speech recognition">
        Word error rate: of every 100 words spoken, about how many each system gets wrong. Lower is better, and it can pass 100 when a system adds words nobody said.
      </LabHeader>

      <section>
        <h2 className="text-lg font-semibold text-fg">Hindi, by test set</h2>
        <p className="mb-3 mt-1 max-w-3xl text-sm leading-relaxed text-soft">Kathbath-Hard adds background noise. Gramvaani is telephone-quality speech in regional varieties of Hindi, and every system struggles with it.</p>
        <Scores {...HINDI} strong={HINDI.columns.length - 1} />
      </section>

      <section>
        <h2 className="text-lg font-semibold text-fg">Average, by language</h2>
        <p className="mb-3 mt-1 max-w-3xl text-sm leading-relaxed text-soft">The mean over the test sets available in each language, so columns aren&apos;t comparable with each other. A dash means no published number.</p>
        <Scores {...LANGUAGES} />
      </section>

      <section className="max-w-3xl space-y-3 text-sm leading-relaxed text-soft">
        <h2 className="text-lg font-semibold text-fg">Where these numbers come from</h2>
        <p>
          We didn&apos;t measure any of them. They are tables 3 and 4 of the {out(VISTAAR.paper, "Vistaar paper")} by AI4Bharat (Interspeech 2023), the team that also trained IndicWhisper and IndicWav2Vec. The test sets and scripts are in their{" "}
          {out(VISTAAR.code, "repository")}. The commercial systems were tested in 2023 and have probably changed since. The paper gives IndicWhisper&apos;s Hindi average as 13.6 in one table and 13.8 in the other; both are shown as printed.
        </p>
        {ours.length > 0 && (
          <p>
            Our own{" "}
            {ours.map((m, i) => (
              <span key={m.id}>
                {i > 0 && ", "}
                <Link href={itemHref("model", m.id)} className="text-brand-hover hover:underline">
                  {m.name}
                </Link>
              </span>
            ))}{" "}
            {ours.length === 1 ? "is" : "are"} still in training and will join this table when measured on the same test sets.
          </p>
        )}
      </section>
    </div>
  );
}

function Scores({ columns, rows, strong }: { columns: string[]; rows: AsrRow[]; strong?: number }) {
  const best = columns.map((_, i) => Math.min(...rows.flatMap((r) => (r.scores[i] === null ? [] : [r.scores[i]!]))));
  return (
    // relative: the screen-reader labels inside are absolutely positioned and must stay within the scroll area
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="bg-surface-2 text-xs text-muted">
          <tr>
            <th className="sticky left-0 bg-surface-2 px-4 py-2 text-left font-medium">System</th>
            {columns.map((c) => (
              <th key={c} className="px-3 py-2 text-right font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.system} className="border-t border-line">
              <th scope="row" className="sticky left-0 bg-ink px-4 py-3 text-left font-medium text-fg">
                {r.system}
                <span className="block text-xs font-normal text-muted">{r.open ? "Open weights" : "Commercial API"}</span>
              </th>
              {r.scores.map((s, i) => (
                <td key={columns[i]} className={`px-3 py-3 text-right tabular-nums ${s === null ? "text-muted" : s === best[i] ? "font-semibold text-fg" : i === strong ? "text-fg" : "text-soft"}`}>
                  {s === null ? (
                    "—"
                  ) : s === best[i] ? (
                    <span className="whitespace-nowrap rounded bg-brand/15 px-1.5 py-0.5" title="Lowest error in this column">
                      {s.toFixed(1)}
                      <span className="sr-only"> (lowest)</span>
                    </span>
                  ) : (
                    s.toFixed(1)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
