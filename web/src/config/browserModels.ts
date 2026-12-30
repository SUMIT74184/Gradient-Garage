import { isPreview } from "@/lib/preview";
import type { MLModel } from "@/lib/types";

/** Tiny models whose weights are served by this site and run by our own few lines of JavaScript. */
export const PLACE_NAMES: Record<string, { file: string; name: string }> = {
  "gradient-garage/placenames-base": { file: "/models/placenames-base.json", name: "Place Names (base)" },
  "gradient-garage/placenames-india": { file: "/models/placenames-india.json", name: "Place Names India (fine-tune)" },
};

/** Tasks the in-browser runner (public/lab/runner.html) handles for models with ONNX weights on Hugging Face. */
export const BROWSER_TASKS = ["sentence-similarity", "image-classification", "text-classification"] as const;
export type BrowserTask = (typeof BROWSER_TASKS)[number];

export function browserEngine(model: MLModel): "placenames" | "onnx" | null {
  if (PLACE_NAMES[model.id]) return "placenames";
  if (isPreview(model) || !model.links.huggingface) return null;
  return (BROWSER_TASKS as readonly string[]).includes(model.task) ? "onnx" : null;
}
