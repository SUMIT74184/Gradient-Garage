/**
 * Rough memory maths for "will it run on my machine?". These are estimates for a single
 * request with a short context; long contexts and batching need more. The page says so.
 */

/** "1.1B" → 1.1e9, "244M" → 2.44e8, "350K" → 3.5e5; anything else → null. */
export function parseParams(params?: string): number | null {
  const m = params?.trim().match(/^([\d.]+)\s*([KMBT])?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const scale = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] ?? "").toUpperCase() as "K" | "M" | "B" | "T"] ?? 1;
  return n * scale;
}

export type Precision = { id: string; label: string; bytes: number; note: string };

export const PRECISIONS: Precision[] = [
  { id: "fp32", label: "FP32", bytes: 4, note: "Full precision" },
  { id: "fp16", label: "FP16 / BF16", bytes: 2, note: "The usual default on GPUs" },
  { id: "int8", label: "8-bit", bytes: 1, note: "bitsandbytes or GGUF Q8_0" },
  { id: "int4", label: "4-bit", bytes: 0.5, note: "bitsandbytes NF4 or GGUF Q4_K_M" },
];

/** Weights plus ~20% for activations, KV cache at a short context and runtime buffers. */
const INFERENCE_OVERHEAD = 1.2;

const GB = 1024 ** 3;

export function inferenceGB(params: number, bytesPerParam: number) {
  return (params * bytesPerParam * INFERENCE_OVERHEAD) / GB;
}

export type TrainingMode = { id: string; label: string; note: string; gb: (params: number) => number };

/** Memory to fine-tune, again ballpark: optimizer state dominates full fine-tuning. */
export const TRAINING_MODES: TrainingMode[] = [
  {
    id: "full",
    label: "Full fine-tune",
    note: "Mixed precision with AdamW: weights, gradients and optimizer state (~16 bytes per parameter) plus activations",
    gb: (p) => (p * 16 * 1.25) / GB,
  },
  {
    id: "lora",
    label: "LoRA",
    note: "BF16 base weights frozen; only small adapter matrices are trained",
    gb: (p) => (p * 2 * 1.4) / GB,
  },
  {
    id: "qlora",
    label: "QLoRA",
    note: "4-bit base weights with BF16 adapters",
    gb: (p) => (p * 0.5 * 1.6 + 0.5 * GB) / GB,
  },
];

export type Device = { id: string; label: string; memoryGB: number; kind: "gpu" | "apple" | "cpu" };

/** Usable share of a device's memory: the OS and driver keep some for themselves. */
export const usableGB = (d: Device) => d.memoryGB * (d.kind === "gpu" ? 0.92 : d.kind === "apple" ? 0.7 : 0.6);

export const DEVICES: Device[] = [
  { id: "cpu-16", label: "Laptop, 16 GB RAM (CPU)", memoryGB: 16, kind: "cpu" },
  { id: "m-16", label: "Apple M-series, 16 GB", memoryGB: 16, kind: "apple" },
  { id: "m-36", label: "Apple M-series, 36 GB", memoryGB: 36, kind: "apple" },
  { id: "rtx3060", label: "RTX 3060 · 12 GB", memoryGB: 12, kind: "gpu" },
  { id: "rtx4070", label: "RTX 4070 · 12 GB", memoryGB: 12, kind: "gpu" },
  { id: "t4", label: "T4 · 16 GB (free Colab)", memoryGB: 16, kind: "gpu" },
  { id: "rtx4090", label: "RTX 4090 · 24 GB", memoryGB: 24, kind: "gpu" },
  { id: "l4", label: "L4 / A10G · 24 GB", memoryGB: 24, kind: "gpu" },
  { id: "a100-40", label: "A100 · 40 GB", memoryGB: 40, kind: "gpu" },
  { id: "a100-80", label: "A100 / H100 · 80 GB", memoryGB: 80, kind: "gpu" },
];

export const DEFAULT_DEVICE = "rtx3060";

export function formatGB(gb: number) {
  if (gb < 0.1) return `${Math.max(1, Math.round(gb * 1024))} MB`;
  if (gb < 10) return `${gb.toFixed(1)} GB`;
  return `${Math.round(gb)} GB`;
}

/** The smallest listed GPU that fits `gb`, or null. */
export function smallestGpu(gb: number) {
  return DEVICES.filter((d) => d.kind === "gpu" && usableGB(d) >= gb).sort((a, b) => a.memoryGB - b.memoryGB)[0] ?? null;
}
