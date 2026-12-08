/** Tasks the "Try it" box can run through Hugging Face Inference, and what each one takes. */
export const TRY_TASKS = {
  "text-generation": "text",
  "text-classification": "text",
  "sentence-similarity": "sentences",
  "image-classification": "image",
  "object-detection": "image",
  "automatic-speech-recognition": "audio",
} as const;

export type TryTask = keyof typeof TRY_TASKS;

export const canTry = (task: string): task is TryTask => task in TRY_TASKS;

/** Largest upload sent on to the inference API */
export const TRY_MAX_BYTES = 5 * 1024 * 1024;

/** Server only: live inference needs a Hugging Face token (web/.env.local: HF_TOKEN=hf_…). */
export const tryItEnabled = () => !!process.env.HF_TOKEN;

export type TryResult =
  | { kind: "text"; text: string }
  | { kind: "labels"; labels: { label: string; score: number }[] }
  | { kind: "boxes"; boxes: { label: string; score: number; box: { xmin: number; ymin: number; xmax: number; ymax: number } }[] };
