"use client";

import { useState, type ReactNode } from "react";
import CopyCommand from "@/components/CopyCommand";
import { KindBadge } from "@/components/ModelCard";
import ModelDrawer from "@/components/ModelDrawer";
import {
  ChipList,
  CodeBlock,
  DrawerSection,
  DrawerShell,
  FactList,
  LanguageDot,
  LinkButtons,
  PageColumns,
  RelatedChip,
  StatTiles,
  ComingSoonNotice,
  isComingSoon,
} from "@/components/ui";
import { formatCompact, formatDate, formatTask } from "@/lib/format";
import { selectionHref } from "@/lib/itemRoutes";
import { countOf } from "@/lib/preview";
import type { Dataset, Demo, Hub, Library, MLModel, Selection } from "@/lib/types";

/** "drawer" stacks everything in one column; "page" (the item's own page) adds a sidebar. */
export type BodyVariant = "drawer" | "page";
type Props = { hub: Hub; onSelect: (s: Selection) => void; variant?: BodyVariant };

function findModels(hub: Hub, ids: string[] = []) {
  const wanted = new Set(ids.map((i) => i.toLowerCase()));
  return hub.models.filter((m) => wanted.has(m.id.toLowerCase()));
}

function ModelChips({ models, onSelect }: { models: MLModel[]; onSelect: Props["onSelect"] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {models.map((m) => (
        <RelatedChip key={m.id} type="model" id={m.id} label={m.name} onClick={() => onSelect({ type: "model", item: m })} />
      ))}
    </div>
  );
}

/** Lays a body out for its variant: main then side in the drawer, two columns on the page. */
function Layout({ variant = "drawer", main, side }: { variant?: BodyVariant; main: ReactNode; side: ReactNode }) {
  if (variant === "page") return <PageColumns main={main} side={side} />;
  return (
    <>
      {main}
      {side}
    </>
  );
}

function Description({ text, variant }: { text: string; variant?: BodyVariant }) {
  return <p className={`leading-relaxed text-soft ${variant === "page" ? "text-base" : "text-sm"}`}>{text}</p>;
}

export function LibraryBody({ lib, hub, onSelect, variant }: { lib: Library } & Props) {
  const models = findModels(hub, lib.usedBy);
  return (
    <Layout
      variant={variant}
      main={
        <>
          {isComingSoon(lib) && <ComingSoonNotice what="library" />}
          <Description text={lib.description} variant={variant} />
          <CopyCommand command={lib.install} />
          {variant !== "page" && <LibraryStats lib={lib} models={models.length} />}
          {!!lib.features?.length && (
            <DrawerSection title="Features">
              <ChipList items={lib.features} />
            </DrawerSection>
          )}
          {lib.usage && (
            <DrawerSection title="Quickstart">
              <CodeBlock code={lib.usage} />
            </DrawerSection>
          )}
        </>
      }
      side={
        <>
          {variant === "page" && <LibraryStats lib={lib} models={models.length} />}
          {models.length > 0 && (
            <DrawerSection title="Checkpoints built with it">
              <ModelChips models={models} onSelect={onSelect} />
            </DrawerSection>
          )}
          <LinkButtons links={lib.links} comingSoon={isComingSoon(lib)} />
        </>
      }
    />
  );
}

function LibraryStats({ lib, models }: { lib: Library; models: number }) {
  return (
    <>
      <StatTiles
        stats={[
          ["Stars", countOf(lib, lib.stars, formatCompact)],
          ["Version", lib.version ? `v${lib.version}` : "—"],
          ["Used by", `${models}`],
        ]}
      />
      <div className="flex items-center gap-4">
        <LanguageDot language={lib.language} />
        <span className="text-xs text-muted">{lib.license}</span>
        <span className="ml-auto text-xs text-muted">Updated {formatDate(lib.updatedAt)}</span>
      </div>
    </>
  );
}

export function DatasetBody({ ds, hub, onSelect, variant }: { ds: Dataset } & Props) {
  const id = ds.id.toLowerCase();
  const models = hub.models.filter((m) => m.datasets?.some((d) => d.toLowerCase() === id));
  const stats = (
    <>
      <StatTiles
        stats={[
          ["Downloads", countOf(ds, ds.downloads, formatCompact)],
          ["Likes", countOf(ds, ds.likes, formatCompact)],
          ["Size", ds.size ?? "—"],
        ]}
      />
      <FactList
        facts={[
          ["Modality", formatTask(ds.modality)],
          ["Task", ds.task && formatTask(ds.task)],
          ["License", ds.license],
          ["Updated", formatDate(ds.updatedAt)],
        ]}
      />
    </>
  );
  return (
    <Layout
      variant={variant}
      main={
        <>
          {isComingSoon(ds) && <ComingSoonNotice what="dataset" />}
          <Description text={ds.description} variant={variant} />
          <CodeBlock
            code={`from datasets import load_dataset

ds = load_dataset("${ds.id}")
print(ds)`}
          />
          {variant !== "page" && stats}
          {!!ds.labels?.length && (
            <DrawerSection title="Labels">
              <ChipList items={ds.labels} />
            </DrawerSection>
          )}
          {ds.notes && (
            <DrawerSection title="Data card notes">
              <p className="rounded-xl border border-gold-500/25 bg-gold-500/5 p-3 text-xs leading-relaxed text-soft">
                {ds.notes}
              </p>
            </DrawerSection>
          )}
        </>
      }
      side={
        <>
          {variant === "page" && stats}
          {models.length > 0 && (
            <DrawerSection title="Checkpoints trained on it">
              <ModelChips models={models} onSelect={onSelect} />
            </DrawerSection>
          )}
          <LinkButtons links={ds.links} comingSoon={isComingSoon(ds)} />
        </>
      }
    />
  );
}

export function DemoBody({ demo, hub, onSelect, variant }: { demo: Demo } & Props) {
  const [live, setLive] = useState(false);
  const models = findModels(hub, demo.models);
  const page = variant === "page";
  const soon = isComingSoon(demo);
  return (
    <Layout
      variant={variant}
      main={
        <>
          {soon && <ComingSoonNotice what="app" />}
          <Description text={demo.description} variant={variant} />
          {soon ? (
            <div className={`dot-bg relative grid w-full place-items-center overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface-2 ${page ? "h-80" : "h-56"}`}>
              <span className="flex flex-col items-center gap-3 text-center">
                <span className="text-5xl opacity-60 grayscale">{demo.emoji ?? "▶"}</span>
                <span className="rounded-full border border-gold-400/30 bg-gold-400/10 px-4 py-1.5 text-sm font-semibold text-gold-300">Coming soon</span>
                <span className="max-w-xs text-[11px] text-muted">The live app opens here once it&apos;s deployed</span>
              </span>
            </div>
          ) : demo.embedUrl ? (
            live ? (
              <iframe
                src={demo.embedUrl}
                title={demo.name}
                allow="camera; microphone; clipboard-write; fullscreen"
                className={`w-full rounded-xl border border-line bg-black ${page ? "h-[720px]" : "h-[560px]"}`}
              />
            ) : (
              <button
                type="button"
                onClick={() => setLive(true)}
                className={`dot-bg group relative grid w-full place-items-center overflow-hidden rounded-xl border border-line bg-surface-2 transition hover:border-brand/40 ${page ? "h-80" : "h-56"}`}
              >
                <span className="absolute inset-0 bg-[radial-gradient(50%_70%_at_50%_50%,color-mix(in_srgb,var(--color-brand)_25%,transparent),transparent_70%)]" />
                <span className="relative flex flex-col items-center gap-3">
                  <span className="text-5xl transition group-hover:scale-110">{demo.emoji ?? "▶"}</span>
                  <span className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-fg">Run it here</span>
                  <span className="text-[11px] text-muted">Loads the live app {page ? "on this page" : "in this panel"}</span>
                </span>
              </button>
            )
          ) : (
            <a
              href={demo.url}
              target="_blank"
              rel="noreferrer"
              className="dot-bg flex h-40 w-full flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface-2 transition hover:border-brand/40"
            >
              <span className="text-5xl">{demo.emoji ?? "▶"}</span>
              <span className="text-sm font-semibold text-brand-hover">Open playground ↗</span>
            </a>
          )}
        </>
      }
      side={
        <>
          <FactList
            facts={[
              ["Runs on", demo.sdk === "web" ? "Web app" : `${formatTask(demo.sdk)}${demo.url.includes("huggingface.co") ? " · Hugging Face" : ""}`],
              ["Likes", countOf(demo, demo.likes, formatCompact)],
              ["Updated", formatDate(demo.updatedAt)],
            ]}
          />
          {models.length > 0 && (
            <DrawerSection title="Checkpoints it runs">
              <ModelChips models={models} onSelect={onSelect} />
            </DrawerSection>
          )}
          <LinkButtons links={{ demo: demo.url }} comingSoon={soon} />
        </>
      }
    />
  );
}

/** Title, subtitle and badge shown above an item, in the drawer and on its page. */
export function itemHeader(selection: Selection): { title: string; subtitle?: string; badge?: ReactNode } {
  const { type, item } = selection;
  if (type === "model") return { title: item.name, subtitle: item.id, badge: <KindBadge kind={item.kind} /> };
  if (type === "library")
    return {
      title: item.name,
      subtitle: item.install,
      badge: item.version && (
        <span className="rounded-md border border-line bg-fg/5 px-2 py-0.5 font-mono text-[11px] text-soft">v{item.version}</span>
      ),
    };
  if (type === "dataset") return { title: item.name, subtitle: item.id };
  return { title: `${item.emoji ? `${item.emoji} ` : ""}${item.name}`, subtitle: item.id };
}

/** The body for any kind of item. */
export function ItemBody({ selection, ...props }: Props & { selection: Selection }) {
  const key = `${selection.type}:${selection.item.id}`;
  switch (selection.type) {
    case "model":
      return <ModelDrawer key={key} model={selection.item} {...props} />;
    case "library":
      return <LibraryBody key={key} lib={selection.item} {...props} />;
    case "dataset":
      return <DatasetBody key={key} ds={selection.item} {...props} />;
    case "demo":
      return <DemoBody key={key} demo={selection.item} {...props} />;
  }
}

/** One drawer for every kind of item; related items open in place. */
export default function HubDrawer({
  selection,
  hub,
  onSelect,
  onClose,
}: Props & { selection: Selection | null; onClose: () => void }) {
  if (!selection) return null;
  const { type, item } = selection;

  return (
    <DrawerShell
      type={type}
      scrollKey={`${type}:${item.id}`}
      itemId={item.id}
      hostedRepo={(item as { hostedRepo?: string }).hostedRepo}
      pageHref={selectionHref(selection)}
      onClose={onClose}
      {...itemHeader(selection)}
    >
      <ItemBody selection={selection} hub={hub} onSelect={onSelect} />
    </DrawerShell>
  );
}
