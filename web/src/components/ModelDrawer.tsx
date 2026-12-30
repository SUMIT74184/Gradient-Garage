"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ReproducibleBadge, isReproducible } from "@/components/model/EvalsPanel";
import {
  ChipList,
  CodeBlock,
  ComingSoonNotice,
  DrawerSection,
  FactList,
  LinkButtons,
  PageColumns,
  RelatedChip,
  SampleTag,
  StatTiles,
  isComingSoon,
} from "@/components/ui";
import { compareHref } from "@/lib/compare";
import { parseParams } from "@/lib/hardware";
import { itemHref, openInPlace } from "@/lib/itemRoutes";
import { formatCompact, formatDate, formatScore, formatTask } from "@/lib/format";
import { countOf, isPreview } from "@/lib/preview";
import type { Hub, MLModel, Selection } from "@/lib/types";

type SnippetTab = "transformers" | "curl";

export function snippet(m: MLModel, tab: SnippetTab) {
  if (tab === "curl") {
    return `curl https://router.huggingface.co/hf-inference/models/${m.id} \\
  -H "Authorization: Bearer $HF_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"inputs": "Hello!"}'`;
  }
  if (m.usage) return m.usage;
  if (m.library === "sentence-transformers") {
    return `from sentence_transformers import SentenceTransformer

model = SentenceTransformer("${m.id}")
embeddings = model.encode(["Hello world", "Open models rock"])`;
  }
  if (m.library === "peft") {
    return `from peft import AutoPeftModelForCausalLM
from transformers import AutoTokenizer

model = AutoPeftModelForCausalLM.from_pretrained("${m.id}")
tokenizer = AutoTokenizer.from_pretrained("${m.id}")`;
  }
  return `from transformers import pipeline

pipe = pipeline("${m.task}", model="${m.id}")
print(pipe(${m.task.includes("image") || m.task.includes("speech") ? '"path/to/input"' : '"Hello!"'}))`;
}

/**
 * A model's details. "drawer" (inside DrawerShell, via HubDrawer) stacks everything in one
 * column; "page" (its own page) puts the content left and the facts in a sidebar.
 */
export default function ModelDrawer({
  model,
  hub,
  onSelect,
  variant = "drawer",
  tryIt,
  onShowTab,
}: {
  model: MLModel;
  hub: Hub;
  onSelect: (s: Selection) => void;
  variant?: "drawer" | "page";
  /** The "Try it" box, shown under the description on the page */
  tryIt?: ReactNode;
  /** On the page: switch to another tab (Evals…) */
  onShowTab?: (tab: "training" | "evals" | "hardware") => void;
}) {
  const [tab, setTab] = useState<SnippetTab>("transformers");

  const id = model.id.toLowerCase();
  const demos = hub.demos.filter((d) => d.models.some((m) => m.toLowerCase() === id));
  const libraries = hub.libraries.filter((l) => l.usedBy?.some((m) => m.toLowerCase() === id));
  const base = model.baseModel
    ? hub.models.find((m) => m.id.toLowerCase() === model.baseModel!.toLowerCase())
    : undefined;
  const fineTunes = hub.models.filter((m) => m.baseModel?.toLowerCase() === id);
  const datasetById = new Map(hub.datasets.map((d) => [d.id.toLowerCase(), d]));

  const description = (
    <p className={`leading-relaxed text-soft ${variant === "page" ? "text-base" : "text-sm"}`}>{model.description}</p>
  );

  const playground = demos[0] && (
    <Link
      href={itemHref("demo", demos[0].id)}
      prefetch={false}
      onClick={openInPlace(() => onSelect({ type: "demo", item: demos[0] }))}
      className="group flex w-full items-center gap-4 rounded-xl border border-brand/30 bg-brand/10 p-4 text-left transition hover:border-brand/60"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/60 text-xl">
        {demos[0].emoji ?? "▶"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-fg">Open in Playground: {demos[0].name}</span>
        <span className="block truncate text-xs text-muted">{demos[0].description}</span>
      </span>
      <span className="text-brand transition group-hover:translate-x-0.5">→</span>
    </Link>
  );

  const stats = (
  <StatTiles
    stats={[
      ["Downloads", countOf(model, model.downloads, formatCompact)],
      ["Likes", countOf(model, model.likes, formatCompact)],
    ]}
  />
  );

  const facts = (
  <FactList
    facts={[
      ["Task", formatTask(model.task)],
      ["Parameters", model.params],
      ["License", model.license],
      ["Framework", model.library],
      ["Base model", model.baseModel],
      ["Updated", formatDate(model.updatedAt)],
    ]}
  />
  );

  const capabilities = !!model.capabilities?.length && (
    <DrawerSection title="What it does">
      <ChipList items={model.capabilities} />
    </DrawerSection>
  );

  const lineage = (base || fineTunes.length > 0) && (
    <DrawerSection title="Lineage">
      <div className="flex flex-wrap gap-1.5">
        {base && (
          <RelatedChip type="model" id={base.id} label={`Base: ${base.name}`} onClick={() => onSelect({ type: "model", item: base })} />
        )}
        {fineTunes.map((m) => (
          <RelatedChip key={m.id} type="model" id={m.id} label={`Fine-tune: ${m.name}`} onClick={() => onSelect({ type: "model", item: m })} />
        ))}
      </div>
    </DrawerSection>
  );

  const corpus = !!model.datasets?.length && (
    <DrawerSection title="Corpus">
      <div className="flex flex-wrap gap-1.5">
        {model.datasets.map((d) => {
          const own = datasetById.get(d.toLowerCase());
          return own ? (
            <RelatedChip key={d} type="dataset" id={own.id} label={own.name} onClick={() => onSelect({ type: "dataset", item: own })} />
          ) : (
            <a
              key={d}
              href={`https://huggingface.co/datasets/${d}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-line px-2 py-1 font-mono text-xs text-soft hover:border-brand/40 hover:text-brand-hover"
            >
              {d} ↗
            </a>
          );
        })}
      </div>
    </DrawerSection>
  );

  const toolkit = libraries.length > 0 && (
    <DrawerSection title="Toolkit">
      <div className="flex flex-wrap gap-1.5">
        {libraries.map((l) => (
          <RelatedChip key={l.id} type="library" id={l.id} label={l.name} onClick={() => onSelect({ type: "library", item: l })} />
        ))}
      </div>
    </DrawerSection>
  );

  const benchmarks = !!model.benchmarks?.length && (
    <DrawerSection title="Benchmarks">
      <ul className="space-y-3 pt-1">
        {model.benchmarks.map((b) => (
          <li key={b.name}>
            <div className="flex justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-soft">
                {b.name}
                {b.lowerIsBetter && <span className="text-muted"> · lower is better</span>}
                {isPreview(model) ? <SampleTag /> : isReproducible(b) && <ReproducibleBadge compact />}
              </span>
              <span className="font-semibold tabular-nums text-gold-300">{formatScore(b.score, b.unit)}</span>
            </div>
            {b.unit === "%" && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fg/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-gold-600 via-gold-400 to-gold-300"
                  style={{ width: `${Math.min(b.score, 100)}%` }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {!isPreview(model) && model.benchmarks.some(isReproducible) &&
        (onShowTab ? (
          <button type="button" onClick={() => onShowTab("evals")} className="mt-3 text-xs text-brand-hover hover:underline">
            How each score was measured →
          </button>
        ) : (
          <a href={`${itemHref("model", model.id)}#evals`} className="mt-3 inline-block text-xs text-brand-hover hover:underline">
            How each score was measured →
          </a>
        ))}
    </DrawerSection>
  );

  const useIt = (
  <div>
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-semibold text-fg">Use it</h3>
      <div className="flex gap-1 rounded-lg border border-line p-0.5">
        {(["transformers", ...(model.links.huggingface ? ["curl"] : [])] as SnippetTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${tab === t ? "bg-fg/10 text-fg" : "text-muted hover:text-fg"}`}
          >
            {t === "transformers" ? "Python" : "cURL"}
          </button>
        ))}
      </div>
    </div>
    <div className="mt-3">
      <CodeBlock code={snippet(model, tab)} />
    </div>
  </div>
  );

  const tags = !!model.tags.length && (
    <div className="flex flex-wrap gap-1.5">
      {model.tags.map((t) => (
        <span key={t} className="rounded-md bg-fg/5 px-2 py-0.5 text-[11px] text-muted">
          #{t}
        </span>
      ))}
    </div>
  );

  const soon = isComingSoon(model);
  const links = <LinkButtons links={model.links} comingSoon={soon} />;
  const notice = soon && <ComingSoonNotice what="checkpoint" />;

  // In the drawer: jump straight to the page's deeper sections
  const page = itemHref("model", model.id);
  const deeper = [
    model.training && { href: `${page}#training`, label: "Training report" },
    model.benchmarks?.length && { href: `${page}#evals`, label: "Evals" },
    parseParams(model.params) && { href: `${page}#hardware`, label: "Will it run on my machine?" },
    { href: compareHref(base ? [base.id, model.id] : [model.id]), label: base ? `Compare with ${base.name}` : "Compare" },
  ].filter(Boolean) as { href: string; label: string }[];
  const quickLinks = (
    <nav aria-label="More about this checkpoint" className="flex flex-wrap gap-1.5">
      {deeper.map((d) => (
        <a key={d.href} href={d.href} className="rounded-lg border border-line px-2.5 py-1 text-xs text-soft transition hover:border-brand/40 hover:text-brand-hover">
          {d.label} →
        </a>
      ))}
    </nav>
  );

  if (variant === "page") {
    return (
      <PageColumns
        main={<>{notice}{description}{!soon && tryIt}{playground}{capabilities}{benchmarks}{useIt}{tags}</>}
        side={<>{stats}{facts}{lineage}{corpus}{toolkit}{links}</>}
      />
    );
  }
  return (
    <>
      {notice}
      {description}
      {playground}
      {stats}
      {quickLinks}
      {facts}
      {capabilities}
      {lineage}
      {corpus}
      {toolkit}
      {benchmarks}
      {useIt}
      {tags}
      {links}
    </>
  );
}
