"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CoverFrame, TaskScene, hash } from "@/components/CoverArt";
import { ItemBody, itemHeader } from "@/components/HubDrawer";
import LibraryCover from "@/components/LibraryCover";
import ModelCard from "@/components/ModelCard";
import ModelCover from "@/components/ModelCover";
import ModelTabs, { type LabData, type TryItMode } from "@/components/model/ModelTabs";
import { useMember } from "@/components/MemberProvider";
import { useSections } from "@/components/SiteContentProvider";
import StatusBadges from "@/components/StatusBadges";
import { HostedRepoLink, SaveButton, TypeIcon, useTypeLabel } from "@/components/ui";
import { href as sectionAnchor } from "@/config/sections";
import { formatTask } from "@/lib/format";
import { compareHref } from "@/lib/compare";
import { selectionHref } from "@/lib/itemRoutes";
import type { Hub, MLModel, Selection } from "@/lib/types";

/** Same 400:96 proportions as the card art, so nothing is cropped */
const COVER = "aspect-[25/6] w-full";

function Cover({ selection, hub }: { selection: Selection; hub: Hub }) {
  switch (selection.type) {
    case "model":
      return <ModelCover model={selection.item} className={COVER} />;
    case "library":
      return <LibraryCover lib={selection.item} className={COVER} />;
    case "dataset": {
      const ds = selection.item;
      return (
        <CoverFrame seed={hash(ds.id)} label={formatTask(ds.modality)} className={COVER}>
          {(uid) => <TaskScene task={ds.task ?? ds.modality} seed={hash(ds.id)} uid={uid} />}
        </CoverFrame>
      );
    }
    case "demo": {
      const demo = selection.item;
      if (demo.cover) {
        return (
          <div className={`overflow-hidden rounded-lg border border-line bg-surface-2 ${COVER}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- admin uploads, already sized by the API */}
            <img src={demo.cover.url} alt={demo.cover.alt} className="size-full object-cover" />
          </div>
        );
      }
      const runs = hub.models.find((m) => demo.models.some((id) => id.toLowerCase() === m.id.toLowerCase()));
      return (
        <CoverFrame seed={hash(demo.id)} label={demo.sdk === "web" ? "web app" : demo.sdk} className={COVER}>
          {(uid) => <TaskScene task={runs?.task ?? ""} seed={hash(demo.id)} uid={uid} />}
        </CoverFrame>
      );
    }
  }
}

function CopyLink() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted transition hover:text-fg"
    >
      {copied ? "✓ Link copied" : "Copy link"}
    </button>
  );
}

/** Up to three other checkpoints: same task first, then same kind. */
function moreModels(model: MLModel, hub: Hub) {
  const others = hub.models.filter((m) => m.id !== model.id);
  const score = (m: MLModel) => (m.task === model.task ? 2 : 0) + (m.kind === model.kind ? 1 : 0);
  return [...others].sort((a, b) => score(b) - score(a)).slice(0, 3);
}

/** An item's own page (/checkpoints/owner/name, /toolkit/name…): header, cover, then the details in two columns. */
export default function ItemPage({ selection, hub, tryIt = "off", lab }: { selection: Selection; hub: Hub; tryIt?: TryItMode; lab?: LabData }) {
  const router = useRouter();
  const sections = useSections();
  const typeLabel = useTypeLabel();
  const { recordView } = useMember();
  const { type, item } = selection;
  const { title, subtitle, badge } = itemHeader(selection);
  const hostedRepo = (item as { hostedRepo?: string }).hostedRepo;

  useEffect(() => {
    recordView(type, item.id);
  }, [type, item.id, recordView]);

  // Related items are links; a plain click moves to their page without a full reload
  const go = useCallback((s: Selection) => router.push(selectionHref(s)), [router]);

  const crumbs = item.id.split("/");
  const more = type === "model" ? moreModels(item, hub) : [];

  return (
    <article className="space-y-8">
      <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted">
        <Link href={`/${sectionAnchor(type)}`} className="inline-flex items-center gap-1.5 hover:text-brand-hover">
          <TypeIcon type={type} className="size-4 text-brand" />
          {sections[type].label}
        </Link>
        {crumbs.map((c, i) => (
          <span key={i} className="inline-flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className="text-fg/25">
              /
            </span>
            <span className={`truncate font-mono ${i === crumbs.length - 1 ? "text-soft" : ""}`}>{c}</span>
          </span>
        ))}
      </nav>

      <header className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <div className="min-w-0">
          <p className="mb-2 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-brand">
            <TypeIcon type={type} className="size-3.5" />
            {typeLabel[type]}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="display break-words text-3xl font-semibold text-fg md:text-4xl">{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="mt-2 truncate font-mono text-sm text-muted">{subtitle}</p>}
          <StatusBadges badges={item.badges} className="mt-3" />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <SaveButton type={type} id={item.id} />
            <CopyLink />
            {type === "model" && (
              <Link
                href={compareHref(item.baseModel && hub.models.some((m) => m.id.toLowerCase() === item.baseModel!.toLowerCase()) ? [item.baseModel, item.id] : [item.id])}
                className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted transition hover:border-brand/40 hover:text-fg"
              >
                ⇄ Compare
              </Link>
            )}
          </div>
        </div>
        <Cover selection={selection} hub={hub} />
      </header>

      {hostedRepo && <HostedRepoLink repo={hostedRepo} />}

      <div className={selection.type === "model" ? "pt-2" : "border-t border-line pt-8"}>
        {selection.type === "model" ? (
          <ModelTabs model={selection.item} hub={hub} onSelect={go} tryIt={tryIt} lab={lab} />
        ) : (
          <ItemBody selection={selection} hub={hub} onSelect={go} variant="page" />
        )}
      </div>

      {more.length > 0 && (
        <section className="border-t border-line pt-8">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-fg">More {sections.model.label.toLowerCase()}</h2>
            <Link href={`/${sectionAnchor("model")}`} className="text-sm text-muted hover:text-brand-hover">
              See all →
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((m) => (
              <ModelCard key={m.id} model={m} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
