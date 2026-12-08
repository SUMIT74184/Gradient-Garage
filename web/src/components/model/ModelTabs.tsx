"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import ModelDrawer from "@/components/ModelDrawer";
import EvalsPanel, { isReproducible } from "@/components/model/EvalsPanel";
import HardwarePanel from "@/components/model/HardwarePanel";
import TrainingPanel from "@/components/model/TrainingPanel";
import TryIt from "@/components/model/TryIt";
import { parseParams } from "@/lib/hardware";
import { canTry } from "@/lib/tryIt";
import type { Hub, MLModel, Selection } from "@/lib/types";

export type TryItMode = "on" | "setup" | "off";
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
}: {
  model: MLModel;
  hub: Hub;
  onSelect: (s: Selection) => void;
  tryIt: TryItMode;
}) {
  const benches = model.benchmarks ?? [];
  const tabs: { id: Tab; label: string; count?: string }[] = [
    { id: "overview", label: "Overview" },
    ...(model.training ? [{ id: "training" as const, label: "Training" }] : []),
    ...(benches.length ? [{ id: "evals" as const, label: "Evals", count: `${benches.filter(isReproducible).length}/${benches.length} ✓` }] : []),
    ...(parseParams(model.params) ? [{ id: "hardware" as const, label: "Hardware" }] : []),
  ];
  const hash = useHash();
  const tab: Tab = tabs.some((t) => t.id === hash) ? (hash as Tab) : "overview";

  const show = useCallback((id: Tab) => {
    window.history.replaceState(window.history.state, "", id === "overview" ? window.location.pathname + window.location.search : `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);

  let panel: ReactNode;
  if (tab === "training" && model.training) panel = <TrainingPanel report={model.training} />;
  else if (tab === "evals") panel = <EvalsPanel model={model} hub={hub} />;
  else if (tab === "hardware") panel = <HardwarePanel model={model} />;
  else
    panel = (
      <ModelDrawer
        model={model}
        hub={hub}
        onSelect={onSelect}
        variant="page"
        onShowTab={show}
        tryIt={tryIt !== "off" && canTry(model.task) ? <TryIt model={model} enabled={tryIt === "on"} /> : undefined}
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
