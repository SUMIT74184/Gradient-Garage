import type { MLModel } from "@/lib/types";

/**
 * A smooth curve from `start` to exactly `end` with a little repeatable noise, used to draw the
 * SAMPLE training reports below. Real reports should carry the logged values instead.
 */
function sampleCurve(
  steps: number,
  start: number,
  end: number,
  { seed, points = 60, noise = 0.02, rate = 4 }: { seed: number; points?: number; noise?: number; rate?: number },
): [number, number][] {
  return Array.from({ length: points + 1 }, (_, i) => {
    const t = i / points;
    const wobble = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    const jitter = (wobble - Math.floor(wobble) - 0.5) * 2 * noise * Math.abs(start - end);
    // Normalised so the last point lands on `end` (it should match the reported score)
    const decay = (Math.exp(-rate * t) - Math.exp(-rate)) / (1 - Math.exp(-rate));
    const y = end + (start - end) * decay + (i === 0 || i === points ? 0 : jitter);
    return [Math.round(t * steps), Math.round(y * 1000) / 1000];
  });
}

const EVALS = "https://huggingface.co/datasets/sumit74184/evals/tree/main";

/**
 * Your local model registry. Add an entry here for every model you want listed.
 *
 * If HF_USERNAME is set, models are also fetched from Hugging Face. When an id
 * here matches a Hugging Face model, live stats (downloads, likes, updatedAt)
 * come from Hugging Face and everything else from this file, so you can use
 * this file to add descriptions and benchmarks to your HF models.
 *
 * The entries below are SAMPLE data — replace them with your own models.
 */
export const localModels: MLModel[] = [
  {
    id: "sumit74184/nutrino",
    name: "Nutrino",
    author: "sumit74184",
    description:
      "Food nutrition model: give it a meal photo, a recipe, a menu item or a label and it estimates calories, energy, sodium, sugar, carbs and fats.",
    task: "image-text-to-text",
    kind: "base",
    license: "apache-2.0",
    tags: ["nutrition", "food", "health", "calories"],
    capabilities: ["Calories", "Energy (kJ)", "Sodium", "Sugar", "Carbohydrates", "Fats", "Protein"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-10-27",
    datasets: ["sumit74184/meal-nutrition"],
    links: { huggingface: "https://huggingface.co/sumit74184/nutrino" },
    source: "local",
  },
  {
    id: "sumit74184/ex-posture",
    name: "Ex",
    author: "sumit74184",
    description:
      "Gym posture model: tracks body keypoints through each rep, checks form against the exercise and flags posture mistakes in real time.",
    task: "keypoint-detection",
    kind: "base",
    license: "apache-2.0",
    tags: ["fitness", "pose-estimation", "gym", "computer-vision"],
    capabilities: ["Pose keypoints", "Rep counting", "Form scoring", "Posture correction cues"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-10-27",
    usage: `from huggingface_hub import snapshot_download

path = snapshot_download("sumit74184/ex-posture")
print("Model files in", path)`,
    datasets: ["sumit74184/gym-form-reps"],
    links: { huggingface: "https://huggingface.co/sumit74184/ex-posture" },
    source: "local",
  },
  {
    id: "sumit74184/airport-ops",
    name: "Airport Ops",
    author: "sumit74184",
    description:
      "Operations intelligence for airports: tracks aircraft and ground movements, hangar usage and passenger crowd density to support logistics and crowd management.",
    task: "object-detection",
    kind: "base",
    license: "apache-2.0",
    tags: ["aviation", "logistics", "crowd-management", "operations"],
    capabilities: ["Aircraft tracking", "Hangar occupancy", "Crowd density", "Ground logistics", "Congestion alerts"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-10-27",
    datasets: ["sumit74184/apron-detections"],
    links: { huggingface: "https://huggingface.co/sumit74184/airport-ops" },
    source: "local",
  },
  {
    id: "sumit74184/aegis-ai-guard-1.1b",
    name: "Aegis AI Guard",
    author: "sumit74184",
    description:
      "Safety guard fine-tuned from a 1.1B model served with Ollama. Detects toxic messages and silently removes them before they reach users.",
    task: "text-classification",
    kind: "fine-tuned",
    baseModel: "TinyLlama/TinyLlama-1.1B-Chat-v1.0",
    params: "1.1B",
    license: "apache-2.0",
    library: "transformers",
    tags: ["safety", "moderation", "toxicity", "ollama"],
    capabilities: ["Toxicity detection", "Silent removal", "Chat moderation"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-10-27",
    links: { huggingface: "https://huggingface.co/sumit74184/aegis-ai-guard-1.1b" },
    source: "local",
  },
  {
    id: "sumit74184/nova-1.1b",
    name: "Nova 1.1B",
    author: "sumit74184",
    description:
      "Compact decoder-only language model pretrained on 300B tokens of filtered web, code and books.",
    task: "text-generation",
    kind: "base",
    params: "1.1B",
    license: "apache-2.0",
    library: "transformers",
    tags: ["llm", "english", "pretrained"],
    downloads: 48210,
    likes: 312,
    updatedAt: "2026-09-14",
    benchmarks: [
      { name: "MMLU", score: 38.4, unit: "%", command: "evalkit run sumit74184/nova-1.1b --suite mmlu --shots 5", evaluatedAt: "2026-09-12", commit: "4be71d0", outputsUrl: `${EVALS}/nova-1.1b` },
      { name: "HellaSwag", score: 61.2, unit: "%", command: "evalkit run sumit74184/nova-1.1b --suite hellaswag --shots 10", evaluatedAt: "2026-09-12", commit: "4be71d0", outputsUrl: `${EVALS}/nova-1.1b` },
      { name: "ARC-C", score: 35.9, unit: "%", command: "evalkit run sumit74184/nova-1.1b --suite arc-c --shots 25", evaluatedAt: "2026-09-12", commit: "4be71d0", outputsUrl: `${EVALS}/nova-1.1b` },
    ],
    gguf: "sumit74184/nova-1.1b-GGUF",
    training: {
      summary: "Pretrained from scratch on 300B tokens of filtered web text, code and books with a Llama-style architecture.",
      method: "Pretraining",
      framework: "torchtitan · PyTorch 2.5",
      hardware: "32× H100 80GB",
      gpuHours: 9200,
      wallClockHours: 288,
      costUsd: 23000,
      trainedAt: "2026-09-01",
      hyperparameters: {
        learning_rate: "4e-4",
        lr_scheduler: "cosine",
        warmup_steps: 2000,
        global_batch_tokens: "2M",
        seq_len: 2048,
        optimizer: "AdamW (β2 = 0.95)",
        weight_decay: 0.1,
        precision: "bf16",
      },
      dataMix: [
        { name: "Filtered web (FineWeb-Edu)", share: 62 },
        { name: "Code (The Stack v2, permissive)", share: 23 },
        { name: "Books and papers", share: 15 },
      ],
      curves: [
        {
          title: "Training loss",
          xLabel: "tokens (B)",
          series: [{ label: "train", points: sampleCurve(300, 10.8, 2.31, { seed: 1, points: 80, noise: 0.006, rate: 6 }) }],
        },
      ],
      findings: [
        { result: "worked", text: "Deduplicating near-identical web pages before tokenizing gave a 0.04 lower final loss for the same token budget." },
        { result: "failed", text: "A 6e-4 peak learning rate diverged twice around 40B tokens; 4e-4 with a longer warmup was stable." },
      ],
      command: "torchrun --nnodes 4 --nproc_per_node 8 train.py --config configs/nova-1.1b.toml",
      logsUrl: "https://wandb.ai/sumit74184/nova-pretrain",
    },
    links: {
      huggingface: "https://huggingface.co/sumit74184/nova-1.1b",
      github: "https://github.com/sumit74184/nova",
    },
    source: "local",
  },
  {
    id: "sumit74184/nova-1.1b-instruct",
    name: "Nova 1.1B Instruct",
    author: "sumit74184",
    description:
      "Instruction-tuned Nova with SFT on curated chat data followed by DPO for helpfulness.",
    task: "text-generation",
    kind: "fine-tuned",
    baseModel: "sumit74184/nova-1.1b",
    datasets: ["HuggingFaceH4/ultrachat_200k", "HuggingFaceH4/ultrafeedback_binarized"],
    params: "1.1B",
    license: "apache-2.0",
    library: "transformers",
    tags: ["chat", "sft", "dpo"],
    downloads: 91544,
    likes: 587,
    updatedAt: "2026-10-02",
    benchmarks: [
      { name: "MMLU", score: 41.7, unit: "%", command: "evalkit run sumit74184/nova-1.1b-instruct --suite mmlu --shots 5", evaluatedAt: "2026-10-01", commit: "9c1e4fa", outputsUrl: `${EVALS}/nova-1.1b-instruct` },
      { name: "HellaSwag", score: 63.0, unit: "%", command: "evalkit run sumit74184/nova-1.1b-instruct --suite hellaswag --shots 10", evaluatedAt: "2026-10-01", commit: "9c1e4fa", outputsUrl: `${EVALS}/nova-1.1b-instruct` },
      { name: "ARC-C", score: 39.4, unit: "%", command: "evalkit run sumit74184/nova-1.1b-instruct --suite arc-c --shots 25", evaluatedAt: "2026-10-01", commit: "9c1e4fa", outputsUrl: `${EVALS}/nova-1.1b-instruct` },
      { name: "MT-Bench", score: 5.8 },
    ],
    gguf: "sumit74184/nova-1.1b-instruct-GGUF",
    training: {
      summary: "Two stages on top of Nova 1.1B: supervised fine-tuning on UltraChat, then DPO on UltraFeedback preference pairs.",
      method: "SFT → DPO",
      framework: "transformers 4.46 · TRL 0.12",
      hardware: "4× A100 80GB",
      gpuHours: 46,
      wallClockHours: 11.5,
      costUsd: 74,
      trainedAt: "2026-09-28",
      hyperparameters: {
        "sft.learning_rate": "2e-5",
        "sft.epochs": 3,
        "sft.global_batch_size": 128,
        "sft.max_seq_len": 2048,
        "sft.packing": true,
        "dpo.beta": 0.1,
        "dpo.learning_rate": "5e-7",
        "dpo.epochs": 1,
        optimizer: "AdamW",
        lr_scheduler: "cosine",
        warmup_ratio: 0.1,
        precision: "bf16",
      },
      dataMix: [
        { name: "HuggingFaceH4/ultrachat_200k", share: 78, note: "SFT" },
        { name: "HuggingFaceH4/ultrafeedback_binarized", share: 22, note: "DPO pairs" },
      ],
      curves: [
        {
          title: "SFT loss",
          xLabel: "step",
          series: [
            { label: "train", points: sampleCurve(4500, 1.92, 1.08, { seed: 2, noise: 0.03 }) },
            { label: "eval", points: sampleCurve(4500, 1.88, 1.17, { seed: 3, points: 15, noise: 0.01 }) },
          ],
        },
        {
          title: "DPO reward accuracy",
          xLabel: "step",
          lowerIsBetter: false,
          series: [{ label: "eval", points: sampleCurve(1200, 0.5, 0.72, { seed: 4, points: 24, noise: 0.03, rate: 3 }) }],
        },
      ],
      findings: [
        { result: "worked", text: "Packing sequences to 2,048 tokens cut SFT time by about 35% with no change in eval loss." },
        { result: "failed", text: "DPO with β = 0.5 over-optimised: MT-Bench fell from 5.6 to 4.9 and answers got long and repetitive." },
        { result: "worked", text: "β = 0.1 with a 5e-7 learning rate kept MMLU within 0.3 points of the SFT checkpoint." },
        { result: "note", text: "MT-Bench is judged by GPT-4, so it isn't part of the reproducible evalkit suite." },
      ],
      command:
        "accelerate launch --num_processes 4 train_sft.py --config configs/nova-instruct-sft.yaml\naccelerate launch --num_processes 4 train_dpo.py --config configs/nova-instruct-dpo.yaml",
      logsUrl: "https://wandb.ai/sumit74184/nova-instruct",
    },
    links: {
      huggingface: "https://huggingface.co/sumit74184/nova-1.1b-instruct",
      demo: "https://huggingface.co/spaces/sumit74184/nova-chat",
    },
    source: "local",
  },
  {
    id: "sumit74184/nova-coder-1.1b",
    name: "Nova Coder 1.1B",
    author: "sumit74184",
    description: "Nova fine-tuned with LoRA on permissively licensed Python and TypeScript.",
    task: "text-generation",
    kind: "fine-tuned",
    baseModel: "sumit74184/nova-1.1b",
    datasets: ["bigcode/the-stack-smol"],
    params: "1.1B",
    license: "apache-2.0",
    library: "peft",
    tags: ["code", "lora"],
    downloads: 22870,
    likes: 204,
    updatedAt: "2026-08-21",
    benchmarks: [
      { name: "HumanEval", score: 29.3, unit: "%" },
      { name: "MBPP", score: 34.8, unit: "%" },
      { name: "MMLU", score: 36.1, unit: "%" },
    ],
    links: { huggingface: "https://huggingface.co/sumit74184/nova-coder-1.1b" },
    source: "local",
  },
  {
    id: "sumit74184/vit-small-plants",
    name: "ViT-S Plant Disease",
    author: "sumit74184",
    description: "ViT-Small fine-tuned to classify 38 plant leaf diseases from field photos.",
    task: "image-classification",
    kind: "fine-tuned",
    baseModel: "google/vit-base-patch16-224",
    datasets: ["plant-village"],
    params: "22M",
    license: "mit",
    library: "transformers",
    tags: ["vision", "agriculture"],
    downloads: 13402,
    likes: 96,
    updatedAt: "2026-07-30",
    benchmarks: [
      { name: "Top-1 Acc", score: 97.6, unit: "%", command: "evalkit run sumit74184/vit-small-plants --suite top1 --dataset plant-village --split test", evaluatedAt: "2026-07-29", commit: "e02a913", outputsUrl: `${EVALS}/vit-small-plants` },
      { name: "F1 (macro)", score: 96.9, unit: "%", command: "evalkit run sumit74184/vit-small-plants --suite f1 --dataset plant-village --split test", evaluatedAt: "2026-07-29", commit: "e02a913", outputsUrl: `${EVALS}/vit-small-plants` },
    ],
    training: {
      summary: "Full fine-tune on PlantVillage leaf photos (38 classes) with RandAugment, on a free Colab GPU.",
      method: "Full fine-tune",
      framework: "transformers 4.46 · timm 1.0",
      hardware: "1× T4 16GB (Colab)",
      gpuHours: 3.5,
      wallClockHours: 3.5,
      costUsd: 0,
      trainedAt: "2026-07-28",
      hyperparameters: { learning_rate: "3e-4", epochs: 10, batch_size: 64, image_size: 224, augmentation: "RandAugment (n=2, m=9)", label_smoothing: 0.1, precision: "fp16" },
      dataMix: [
        { name: "plant-village (train)", share: 80 },
        { name: "plant-village (validation)", share: 20, note: "early stopping" },
      ],
      curves: [
        {
          title: "Loss",
          xLabel: "epoch",
          series: [
            { label: "train", points: sampleCurve(10, 2.9, 0.12, { seed: 5, points: 40, noise: 0.015 }) },
            { label: "eval", points: sampleCurve(10, 2.6, 0.16, { seed: 6, points: 10, noise: 0.01 }) },
          ],
        },
        {
          title: "Eval accuracy (%)",
          xLabel: "epoch",
          lowerIsBetter: false,
          series: [{ label: "eval", points: sampleCurve(10, 61, 97.6, { seed: 7, points: 10, noise: 0.01 }) }],
        },
      ],
      findings: [
        { result: "worked", text: "Photos from the field were the weak spot; RandAugment closed most of that gap (+2.1 points on field images)." },
        { result: "failed", text: "Freezing the backbone and training only the head topped out at 91% accuracy." },
      ],
      command: "python train.py --model vit_small_patch16_224 --dataset plant-village --epochs 10 --lr 3e-4",
    },
    links: { huggingface: "https://huggingface.co/sumit74184/vit-small-plants" },
    source: "local",
  },
  {
    id: "sumit74184/whisper-small-hi",
    name: "Whisper Small Hindi",
    author: "sumit74184",
    description: "Whisper Small fine-tuned for Hindi speech recognition on Common Voice.",
    task: "automatic-speech-recognition",
    kind: "fine-tuned",
    baseModel: "openai/whisper-small",
    datasets: ["mozilla-foundation/common_voice_17_0"],
    params: "244M",
    license: "apache-2.0",
    library: "transformers",
    tags: ["speech", "hindi"],
    downloads: 30117,
    likes: 178,
    updatedAt: "2026-10-11",
    benchmarks: [
      {
        name: "WER",
        score: 18.2,
        unit: "%",
        lowerIsBetter: true,
        command: "evalkit run sumit74184/whisper-small-hi --suite wer --dataset mozilla-foundation/common_voice_17_0 --config hi --split test",
        evaluatedAt: "2026-10-10",
        commit: "71c0b3e",
        outputsUrl: `${EVALS}/whisper-small-hi`,
      },
    ],
    training: {
      summary: "Fine-tuned openai/whisper-small on the Hindi split of Common Voice 17 and evaluated on its test set.",
      method: "Full fine-tune",
      framework: "transformers 4.46",
      hardware: "1× RTX 4090 24GB",
      gpuHours: 9,
      wallClockHours: 9,
      costUsd: 4,
      trainedAt: "2026-10-09",
      hyperparameters: { learning_rate: "1e-5", max_steps: 5000, warmup_steps: 500, batch_size: 32, gradient_checkpointing: true, precision: "fp16" },
      dataMix: [
        { name: "common_voice_17_0 · hi (train)", share: 82 },
        { name: "common_voice_17_0 · hi (validation)", share: 18 },
      ],
      curves: [
        {
          title: "Loss",
          xLabel: "step",
          series: [
            { label: "train", points: sampleCurve(5000, 1.4, 0.21, { seed: 8, noise: 0.04 }) },
            { label: "eval", points: sampleCurve(5000, 1.1, 0.29, { seed: 9, points: 10, noise: 0.01 }) },
          ],
        },
        {
          title: "Eval WER (%)",
          xLabel: "step",
          series: [{ label: "eval", points: sampleCurve(5000, 63, 18.2, { seed: 10, points: 10, noise: 0.01 }) }],
        },
      ],
      findings: [
        { result: "failed", text: "Scoring with Whisper's English text normaliser stripped Devanagari marks and inflated WER; the basic normaliser fixed it." },
        { result: "worked", text: "Adding the validation split to training after picking hyperparameters lowered test WER by 1.1 points." },
      ],
      command: "python run_speech_recognition_seq2seq.py --config configs/whisper-small-hi.yaml",
    },
    links: { huggingface: "https://huggingface.co/sumit74184/whisper-small-hi" },
    source: "local",
  },
  {
    id: "sumit74184/minilm-embed-v2",
    name: "MiniLM Embed v2",
    author: "sumit74184",
    description: "Sentence embedding model for semantic search, distilled from a larger encoder.",
    task: "sentence-similarity",
    kind: "base",
    params: "33M",
    license: "mit",
    library: "sentence-transformers",
    tags: ["embeddings", "retrieval"],
    downloads: 64008,
    likes: 241,
    updatedAt: "2026-06-05",
    benchmarks: [
      { name: "MTEB Avg", score: 58.9, unit: "%" },
      { name: "STS-B", score: 84.3, unit: "%" },
    ],
    links: { huggingface: "https://huggingface.co/sumit74184/minilm-embed-v2" },
    source: "local",
  },
];
