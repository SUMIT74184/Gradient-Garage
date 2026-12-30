"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import ModelDrawer from "@/components/ModelDrawer";
import EvalsPanel, { isReproducible } from "@/components/model/EvalsPanel";
import HardwarePanel from "@/components/model/HardwarePanel";
import TrainingPanel from "@/components/model/TrainingPanel";
import TryIt from "@/components/model/TryIt";
import OnnxDemo from "@/components/lab/OnnxDemo";
import PlaceNamesDemo from "@/components/lab/PlaceNamesDemo";
import { browserEngine, type BrowserTask } from "@/config/browserModels";
import { parseParams } from "@/lib/hardware";
import type { Reruns } from "@/lib/lab-types";
import { isPreview } from "@/lib/preview";
import { canTry } from "@/lib/tryIt";
import type { Hub, MLModel, Selection } from "@/lib/types";

export type TryItMode = "on" | "setup" | "off";
/** What the Evals tab needs from the Lab; absent for checkpoints still in training */
export type LabData = { reruns: Reruns | null; siteUrl: string };
type Tab = "overview" | "training" | "evals" | "hardware";

/** The URL hash, kept in sync with the tabs (replaceState + a synthetic hashchange, so no history spam). */
function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");

/** A checkpoint's page body: Overview · Training · Evals · Hardware, each only when there's something to show. */
export default function ModelTabs({
  model,
  hub,
  onSelect,
  tryIt,
  lab,
}: {
  model: MLModel;
  hub: Hub;
  onSelect: (s: Selection) => void;
  tryIt: TryItMode;
  lab?: LabData;
}) {
  const benches = model.benchmarks ?? [];
  const tabs: { id: Tab; label: string; count?: string }[] = [
    { id: "overview", label: "Overview" },
    ...(model.training ? [{ id: "training" as const, label: "Training" }] : []),
    ...(benches.length ? [{ id: "evals" as const, label: "Evals", count: isPreview(model) ? undefined : `${benches.filter(isReproducible).length}/${benches.length} ✓` }] : []),
    ...(parseParams(model.params) ? [{ id: "hardware" as const, label: "Hardware" }] : []),
  ];
  const hash = useHash();
  const tab: Tab = tabs.some((t) => t.id === hash) ? (hash as Tab) : "overview";

  const show = useCallback((id: Tab) => {
    window.history.replaceState(window.history.state, "", id === "overview" ? window.location.pathname + window.location.search : `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);

  const engine = browserEngine(model);
  const local = engine && (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-base font-semibold text-fg">Run it in your browser</h2>
      <p className="mb-4 mt-1 text-sm text-muted">It runs on your device. Nothing you enter is uploaded.</p>
      {engine === "placenames" ? <PlaceNamesDemo ids={[model.id]} /> : <OnnxDemo model={model.id} task={model.task as BrowserTask} />}
    </section>
  );

  let panel: ReactNode;
  if (tab === "training" && model.training) panel = <TrainingPanel report={model.training} sample={isPreview(model)} />;
  else if (tab === "evals") panel = <EvalsPanel model={model} hub={hub} lab={lab} />;
  else if (tab === "hardware") panel = <HardwarePanel model={model} />;
  else
    panel = (
      <ModelDrawer
        model={model}
        hub={hub}
        onSelect={onSelect}
        variant="page"
        onShowTab={show}
        tryIt={
          // Models that only live here have nothing on Hugging Face's servers to call
          local || (tryIt !== "off" && canTry(model.task) && (model.links.huggingface || isPreview(model)) ? <TryIt model={model} enabled={tryIt === "on"} /> : undefined)
        }
      />
    );

  return (
    <div>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Checkpoint sections" className="-mt-px mb-8 flex gap-1 overflow-x-auto border-b border-line">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="model-tabpanel"
              onClick={() => show(t.id)}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition ${
                tab === t.id ? "border-brand font-medium text-fg" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              {t.label}
              {t.count && <span className="rounded-full bg-fg/8 px-1.5 py-px text-[11px] tabular-nums text-soft">{t.count}</span>}
            </button>
          ))}
        </div>
      )}
      <div id="model-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {panel}
      </div>
    </div>
  );
}
