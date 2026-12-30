import CopyCommand from "@/components/CopyCommand";
import GoldParticleWave from "@/components/GoldParticleWave";
import BenchBars from "@/components/motion/BenchBars";
import CountUp from "@/components/motion/CountUp";
import LineageTree from "@/components/motion/LineageTree";
import NeuralNet from "@/components/motion/NeuralNet";
import TerminalDemo from "@/components/motion/TerminalDemo";
import WordFlip from "@/components/motion/WordFlip";
import { Logo } from "@/components/Navbar";
import Rich from "@/components/Rich";
import { href } from "@/config/sections";
import type { SiteContent } from "@/lib/content/defaults";
import { itemHref } from "@/lib/itemRoutes";
import { measuredOnly } from "@/lib/preview";
import type { MLModel } from "@/lib/types";

type WithContent = { content: SiteContent };

const LOCAL_RUN = "python examples/placenames/run.py sample --prefix ra";

/** Placeholders available in landing copy */
function varsFor(content: SiteContent, models: MLModel[] = []) {
  const { site } = content;
  return {
    name: site.name,
    license: site.license,
    author: site.author,
    models: models.length,
    ready: measuredOnly(models).length,
    tasks: new Set(models.map((m) => m.task)).size,
    fineTunes: models.filter((m) => m.kind === "fine-tuned").length,
  };
}

/** "Built with" strip under the hero. */
export function StackStrip({ content }: WithContent) {
  const stack = content.landing.stack.items;
  return (
    <div className="mx-auto mt-12 w-full max-w-[1400px] px-6 md:px-12 lg:mt-16" data-reveal>
      <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:gap-10">
        <p className="whitespace-nowrap text-xs uppercase tracking-[0.2em] text-muted">Runs on</p>
        <div className="relative w-full max-w-3xl overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
          <div className="flex w-max animate-[marquee_28s_linear_infinite] gap-12">
            {[...stack, ...stack].map((s, i) => (
              <span key={i} className="whitespace-nowrap font-mono text-lg text-fg/55 transition-opacity hover:text-fg">
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Centered display manifesto quote. */
export function Manifesto({ content }: WithContent) {
  const { site } = content;
  return (
    <div className="mx-auto mt-16 w-full max-w-[1100px] px-6 md:px-12 lg:mt-24" data-reveal>
      <hr className="mx-auto mb-10 w-32 border-t-2 border-fg/20 lg:mb-14 lg:w-40" />
      <blockquote className="text-center">
        <p className="display text-2xl leading-tight text-fg sm:text-3xl md:text-4xl xl:text-5xl">
          <Rich text={content.landing.manifesto.text} vars={varsFor(content)} />
        </p>
        <footer className="mt-6 flex items-center justify-center gap-2.5 text-sm text-muted">
          <Logo size={36} />
          <span>
            <span className="text-fg">{site.author}</span>, {site.authorRole}
          </span>
        </footer>
      </blockquote>
    </div>
  );
}

/** Dot-grid band with a terminal-styled description card. */
export function WhatIs({ models, content }: WithContent & { models: MLModel[] }) {
  const { site } = content;
  const copy = content.landing.whatIs;
  const vars = varsFor(content, models);
  return (
    <div className="mt-16 w-full bg-stone lg:mt-24">
      <div className="dot-bg glow-warm py-16 lg:py-24">
      <section className="mx-auto w-full max-w-[920px] px-6 md:px-12" data-reveal>
        <h2 className="display mb-10 text-center text-3xl md:text-4xl lg:mb-12 xl:text-5xl">
          <Rich text={copy.title} vars={vars} accent="text-brand" />
        </h2>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface bg-gradient-to-br from-brand/20 via-transparent to-transparent shadow-lg">
          <div className="flex items-center gap-2 border-b border-fg/10 px-5 py-3 md:px-7">
            <span className="size-2.5 rounded-full bg-fg/15" />
            <span className="size-2.5 rounded-full bg-fg/15" />
            <span className="size-2.5 rounded-full bg-fg/15" />
            <span className="ml-3 font-mono text-xs tracking-wide text-muted">
              <span className="text-fg/40">&gt;_</span> /{site.name} --describe
            </span>
          </div>
          <div className="px-6 py-8 md:px-10 md:py-10">
            <p className="text-base leading-[1.7] text-fg/90 md:text-lg">
              <Rich text={copy.body} vars={vars} />
            </p>
            <p className="mt-8 font-mono text-xs tracking-wide text-muted">
              <span className="text-fg/40">{"//"}</span> <Rich text={copy.footnote} vars={vars} />
            </p>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}

/** Headline + dithered card with copyable command and a live typing terminal. */
export function TryItOut({ models, content }: WithContent & { models: MLModel[] }) {
  const copy = content.landing.tryIt;
  const vars = varsFor(content, models);
  // Only offer a Hugging Face download for a model that is really there; until then, run the one in this repo
  const released = measuredOnly(models).find((m) => m.task === "text-generation" && m.links.huggingface)?.id;
  return (
    <>
      <h2 className="display col-span-full text-center text-3xl leading-tight tracking-tight md:text-4xl xl:text-5xl" data-reveal>
        <Rich
          text={copy.title}
          vars={{ ...vars, words: <WordFlip words={copy.words} className="text-brand" /> }}
        />
      </h2>
      <div
        className="relative col-span-full flex min-h-[520px] flex-col items-center justify-center gap-6 overflow-hidden rounded-2xl p-6 md:p-10 lg:min-h-[560px] lg:gap-8"
        data-reveal
      >
        {/* Pixel-dither field; the elephant photo is re-drawn as particles */}
        <div className="absolute inset-0 -z-10 bg-[#2a1206]">
          <GoldParticleWave shape="square" bias="none" spacing={6} intensity={1.6} floor={0.32} speed={0.6}
            image={copy.image.src}
            imageFocus={[0.65, 0.78]}
            imageZoom={1.5}
          />
        </div>
        <div className="w-full max-w-[800px] rounded-2xl border border-line bg-surface p-2 text-fg shadow-lg">
          <div className="flex flex-col gap-2 sm:flex-row">
            <span className="self-start rounded-xl border-2 border-brand/50 px-2 py-1 text-center font-mono text-sm font-bold uppercase text-brand sm:self-auto sm:content-center sm:py-0">
              Try it out
            </span>
            <CopyCommand command={released ? `huggingface-cli download ${released}` : LOCAL_RUN} />
          </div>
          <p className="mt-2 px-1 text-xs text-muted">
            <Rich text={copy.note} vars={vars} code="font-mono text-fg" />
          </p>
          <div className="mt-2">
            <TerminalDemo modelId={released} />
          </div>
        </div>
        {copy.image.credit && (
          <a
            href={copy.image.href || undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-3 right-4 rounded-full bg-black/50 px-2.5 py-1 text-[10px] text-white/70 backdrop-blur-sm hover:text-white"
          >
            Photo: {copy.image.credit}
          </a>
        )}
        <div className="w-full max-w-[800px] rounded-2xl bg-black/85 p-5 text-sm leading-relaxed text-white backdrop-blur-sm md:text-base lg:p-6">
          <p>
            <Rich text={copy.blurb} vars={vars} />
          </p>
        </div>
      </div>
    </>
  );
}

/** Four feature cards, each with its own motion graphic. */
export function Features({ models, content }: WithContent & { models: MLModel[] }) {
  const { site } = content;
  const vars = varsFor(content, models);
  // The cards talk about released models, so show those; before any exist, the planned ones stand in
  const released = measuredOnly(models);
  const pool = released.length ? released : models;
  const fineTunes = pool.filter((m) => m.kind === "fine-tuned" && m.baseModel);
  const lineageBase = fineTunes.find((m) => fineTunes.some((f) => f !== m && f.baseModel === m.baseModel))?.baseModel
    ?? fineTunes[0]?.baseModel;
  const lineageKids = fineTunes.filter((m) => m.baseModel === lineageBase).map((m) => m.id);
  const checkpoint = pool.find((m) => m.id === lineageBase) ?? pool.find((m) => m.kind === "base") ?? pool[0];
  const bars = measuredOnly(models).flatMap((m) => {
    const score = m.benchmarks?.find((b) => b.name === "MMLU");
    return score ? [{ label: m.name, value: score.score }] : [];
  }).sort((a, b) => b.value - a.value).slice(0, 5);

  const previews = [
    <figure key="weights" className="relative flex h-full min-h-44 flex-col overflow-hidden">
      <div aria-hidden="true" className="dot-bg absolute inset-0 opacity-60" />
      <NeuralNet className="relative my-auto h-40 w-full" />
      {checkpoint && (
        <figcaption className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-brand/15 bg-ink/85 px-5 py-2 font-mono text-xs text-soft">
          <span className="min-w-0 wrap-anywhere">{checkpoint.id}</span>
          <span className="text-brand-hover">{[checkpoint.params, checkpoint.license].filter(Boolean).join(" · ")}</span>
        </figcaption>
      )}
    </figure>,
    lineageBase && <LineageTree key="lineage" base={lineageBase} branches={lineageKids} />,
    bars.length > 0 && <BenchBars key="scores" items={bars} />,
    <figure key="patch" className="mx-auto w-full max-w-md overflow-hidden rounded-lg border border-line-strong bg-ink font-mono text-xs">
      <figcaption className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2.5 text-soft">
        <span aria-hidden="true" className="text-brand">±</span> Model contribution
      </figcaption>
      <pre className="whitespace-pre-wrap wrap-anywhere border-l-2 border-emerald-400/70 bg-emerald-400/6 px-4 py-3 leading-5 text-emerald-200">
        <code>{'+ { id: "you/your-model", kind: "fine-tuned" }'}</code>
      </pre>
      <pre className="whitespace-pre-wrap wrap-anywhere px-4 py-3 leading-5 text-soft"><code><span className="text-brand">$</span>{' git commit -m "add your-model"'}</code></pre>
    </figure>,
  ];
  const destinations = [checkpoint ? itemHref("model", checkpoint.id) : href("model"), "#fine-tuned", "#leaderboard", site.githubUrl];

  return (
    <>
      <blockquote className="col-span-full my-4 text-center lg:my-8" data-reveal>
        <p className="display text-2xl leading-tight text-fg md:text-3xl xl:text-4xl">
          <Rich text={content.landing.quote.text} vars={vars} />
        </p>
        <footer className="mt-3 text-sm text-muted">— {site.author}</footer>
      </blockquote>

      <div className="col-span-full grid min-w-0 gap-4 md:grid-cols-12 lg:gap-5">
        {content.landing.features.items.map((feature, i) => (
          <article key={feature.title} data-reveal className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface ${i === 0 || i === 3 ? "md:col-span-7" : "md:col-span-5"}`}>
            {previews[i] && (
              <div className={`grid flex-1 items-center border-b border-line ${i === 0 ? "bg-linear-to-br from-brand/25 via-brand/5 to-stone" : "bg-stone p-5 sm:px-8"}`}>
                {previews[i]}
              </div>
            )}
            <div className="p-6 lg:p-8">
              <h3 className="display text-balance text-2xl leading-tight text-fg sm:text-3xl">{feature.title}</h3>
              <p className="mt-3 max-w-prose text-sm leading-relaxed text-soft lg:text-base">
                <Rich text={feature.body} vars={vars} />
              </p>
              {(feature.cta || (i === 0 && checkpoint)) && destinations[i] && (
                <a href={destinations[i]} target={i === 3 ? "_blank" : undefined} rel={i === 3 ? "noopener" : undefined}
                  className="group mt-3 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-brand-hover underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
                  {feature.cta || "View model card"}<span aria-hidden="true" className="transition-transform motion-safe:group-hover:translate-x-1">{i === 3 ? "↗" : "→"}</span>
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

/** Big open-source call-out with animated stats. */
export function OpenSource({ models, content }: WithContent & { models: MLModel[] }) {
  const { site } = content;
  const copy = content.landing.openSource;
  const downloads = models.reduce((s, m) => s + m.downloads, 0);
  const likes = models.reduce((s, m) => s + m.likes, 0);
  const authors = [...new Set(models.map((m) => m.author))];
  return (
    <div className="col-span-full mt-16 flex flex-col items-center gap-6 rounded-3xl bg-[radial-gradient(50%_70%_at_50%_0%,color-mix(in_srgb,var(--color-brand)_16%,transparent),transparent_75%)] py-12 text-center lg:mt-24 lg:py-16" data-reveal>
      <h2 className="display text-4xl tracking-tight text-brand lg:text-5xl">
        <a href={site.githubUrl} target="_blank" rel="noopener" className="transition-colors hover:text-brand-hover">
          {copy.title}
        </a>
      </h2>
      <p className="display flex flex-wrap items-center justify-center gap-x-3 text-2xl tracking-tight text-fg/60 md:text-3xl">
        <span>
          <CountUp value={models.length} /> models
        </span>
        {/* Real counts from Hugging Face; nothing is shown until there is something to count */}
        {downloads > 0 && (
          <>
            <span aria-hidden="true" className="text-fg/25">·</span>
            <span>
              <CountUp value={downloads} compact /> downloads
            </span>
          </>
        )}
        {likes > 0 && (
          <>
            <span aria-hidden="true" className="text-fg/25">·</span>
            <span>
              <CountUp value={likes} compact /> likes
            </span>
          </>
        )}
      </p>
      <p className="max-w-2xl text-base leading-relaxed text-muted lg:text-lg">
        <Rich text={copy.body} vars={varsFor(content, models)} accent="font-medium text-fg" />
      </p>
      <div className="mt-2 flex flex-row flex-wrap items-center justify-center">
        {authors.slice(0, 12).map((a, i) => (
          <span
            key={a}
            title={a}
            className="display -mr-3 grid size-10 place-items-center rounded-full border-4 border-ink bg-gradient-to-br from-gold-300 to-brand text-lg text-brand-fg md:size-12"
            style={{ zIndex: 20 - i }}
          >
            {a[0]?.toUpperCase()}
          </span>
        ))}
      </div>
      <a href={site.githubUrl} target="_blank" rel="noopener" className="text-sm text-muted hover:text-fg hover:underline">
        {copy.cta}
      </a>
    </div>
  );
}

export function Faq({ content }: WithContent) {
  const items = content.landing.faq.items;
  const vars = varsFor(content);
  return (
    <section id="faq" aria-labelledby="faq-heading" className="grid scroll-mt-24 gap-6 border-y border-line py-8 md:grid-cols-[1fr_2fr] lg:gap-16 lg:py-12">
      <h2 id="faq-heading" className="display max-w-xs text-balance text-3xl leading-tight text-fg lg:text-4xl">
        Frequently asked questions
      </h2>
      <div className="divide-y divide-line rounded-xl border border-line bg-surface px-4 sm:px-6">
        {items.map((f, i) => (
          <details key={f.q} open={i === 0} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-5 text-base font-medium text-fg hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
              {f.q}
              <span aria-hidden="true" className="relative grid size-7 shrink-0 place-items-center rounded-full border border-line-strong text-brand-hover group-open:bg-brand/10">
                <span className="absolute h-px w-2.5 bg-current" />
                <span className="absolute h-2.5 w-px bg-current group-open:hidden" />
              </span>
            </summary>
            <div className="max-w-prose pb-5 pr-3 text-sm leading-relaxed text-soft sm:pr-10 sm:text-base">
              <Rich text={f.a} vars={vars} />
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
