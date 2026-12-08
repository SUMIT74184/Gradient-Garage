import { CoverFrame, TaskScene, hash } from "@/components/CoverArt";
import type { MLModel } from "@/lib/types";

/** Generated cover art: a task illustration over a warm mesh glow, varied by the model id. */
export default function ModelCover({ model, className = "h-24" }: { model: MLModel; className?: string }) {
  if (model.cover) {
    return (
      <div className={`relative overflow-hidden rounded-lg border border-line bg-surface-2 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- admin uploads, already sized by the API */}
        <img
          src={model.cover.url}
          alt={model.cover.alt}
          width={model.cover.width}
          height={model.cover.height}
          loading="lazy"
          className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>
    );
  }
  const seed = hash(model.id);
  return (
    <CoverFrame seed={seed} label={model.task.replace(/-/g, " ")} className={className}>
      {(uid) => <TaskScene task={model.task} seed={seed} uid={uid} />}
    </CoverFrame>
  );
}
