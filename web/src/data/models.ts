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
 * Two kinds of entries follow. The Place Names models are real: trained and measured with
 * examples/placenames. Everything marked `badges: ["coming_soon"]` is still in training and its scores
 * and reports are SAMPLE data. The site labels them as samples and keeps them out of the leaderboard,
 * the failure log and share cards. When one ships, replace its numbers with measured ones *before*
 * removing the badge. Downloads and likes stay 0 until Hugging Face reports real ones.
 */
export const localModels: MLModel[] = [
  {
    id: "gradient-garage/placenames-base",
    name: "Place Names",
    author: "gradient-garage",
    description:
      "A tiny character-level model that learns how town names are spelled around the world, then invents new ones. It runs in your browser.",
    task: "text-generation",
    kind: "base",
    params: "31K",
    license: "cc-by-4.0",
    library: "numpy",
    tags: ["tiny", "names", "character-level", "cpu"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-12-30",
    usage: `# in examples/placenames of this repo; needs Python 3.10+ and numpy
python run.py sample weights/placenames-base.npz --prefix ra`,
    benchmarks: [
      { name: "World names perplexity", score: 10.184, lowerIsBetter: true, command: "cd examples/placenames && python run.py eval weights/placenames-base.npz", evaluatedAt: "2026-12-30" },
      { name: "India names perplexity", score: 13.984, lowerIsBetter: true, command: "cd examples/placenames && python run.py eval weights/placenames-base.npz", evaluatedAt: "2026-12-30" },
    ],
    training: {
      summary: "Trained from scratch on 54,000 town names from every country except India, on one CPU thread.",
      method: "From scratch",
      framework: "numpy",
      hardware: "AMD Ryzen 3 5425U (CPU only, 1 thread)",
      wallClockHours: 0.029,
      trainedAt: "2026-12-30",
      hyperparameters: {"learning_rate": 0.003, "schedule": "cosine", "steps": 20000, "batch_size": 512, "context": 8, "embedding_dim": 16, "hidden_units": 192, "optimizer": "Adam", "seed": 0},
      dataMix: [{"name": "GeoNames cities1000, every country except India (CC BY 4.0)", "share": 100}],
      curves: [
        {
          title: "Loss",
          xLabel: "step",
          series: [
            { label: "Training", points: [[1, 3.397], [500, 2.539], [1000, 2.508], [1500, 2.479], [2000, 2.448], [2500, 2.43], [3000, 2.419], [3500, 2.383], [4000, 2.37], [4500, 2.345], [5000, 2.342], [5500, 2.33], [6000, 2.321], [6500, 2.323], [7000, 2.313], [7500, 2.312], [8000, 2.303], [8500, 2.295], [9000, 2.287], [9500, 2.296], [10000, 2.283], [10500, 2.284], [11000, 2.277], [11500, 2.275], [12000, 2.287], [12500, 2.267], [13000, 2.254], [13500, 2.258], [14000, 2.266], [14500, 2.263], [15000, 2.254], [15500, 2.253], [16000, 2.253], [16500, 2.252], [17000, 2.251], [17500, 2.248], [18000, 2.261], [18500, 2.256], [19000, 2.253], [19500, 2.247], [20000, 2.25]] },
            { label: "India names (held out)", points: [[1, 3.398], [1000, 2.644], [2000, 2.608], [3000, 2.622], [4000, 2.624], [5000, 2.629], [6000, 2.644], [7000, 2.63], [8000, 2.658], [9000, 2.653], [10000, 2.644], [11000, 2.642], [12000, 2.632], [13000, 2.629], [14000, 2.635], [15000, 2.636], [16000, 2.644], [17000, 2.646], [18000, 2.641], [19000, 2.636], [20000, 2.638]] },
            { label: "World names (held out)", points: [[1, 3.398], [1000, 2.513], [2000, 2.472], [3000, 2.427], [4000, 2.4], [5000, 2.383], [6000, 2.372], [7000, 2.361], [8000, 2.355], [9000, 2.348], [10000, 2.345], [11000, 2.339], [12000, 2.334], [13000, 2.333], [14000, 2.33], [15000, 2.328], [16000, 2.325], [17000, 2.323], [18000, 2.322], [19000, 2.321], [20000, 2.321]] },
          ],
        },
      ],
      findings: [
        { result: "worked", text: "A learning rate of 0.003 with cosine decay took held-out perplexity on world names to 10.18 in 20,000 steps, in under two minutes on one CPU thread." },
        { result: "note", text: "This model never saw a name from India, and it shows: perplexity on Indian towns is 13.98." },
      ],
      command: "cd examples/placenames && python run.py train",
    },
    links: {},
    source: "local",
  },
  {
    id: "gradient-garage/placenames-india",
    name: "Place Names India",
    author: "gradient-garage",
    description:
      "Place Names fine-tuned on Indian towns, so the names it invents sound Indian. It runs in your browser.",
    task: "text-generation",
    kind: "fine-tuned",
    baseModel: "gradient-garage/placenames-base",
    params: "31K",
    license: "cc-by-4.0",
    library: "numpy",
    tags: ["tiny", "names", "character-level", "cpu", "india"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-12-30",
    usage: `# in examples/placenames of this repo; needs Python 3.10+ and numpy
python run.py sample weights/placenames-india.npz --prefix ra`,
    benchmarks: [
      { name: "India names perplexity", score: 7.806, lowerIsBetter: true, command: "cd examples/placenames && python run.py eval weights/placenames-india.npz", evaluatedAt: "2026-12-30" },
      { name: "World names perplexity", score: 18.947, lowerIsBetter: true, command: "cd examples/placenames && python run.py eval weights/placenames-india.npz", evaluatedAt: "2026-12-30" },
    ],
    training: {
      summary: "Fine-tuned from Place Names on 6,100 Indian town names, on one CPU thread.",
      method: "Fine-tune",
      framework: "numpy",
      hardware: "AMD Ryzen 3 5425U (CPU only, 1 thread)",
      wallClockHours: 0.006,
      trainedAt: "2026-12-30",
      hyperparameters: {"learning_rate": 0.001, "schedule": "cosine", "steps": 4000, "batch_size": 512, "context": 8, "embedding_dim": 16, "hidden_units": 192, "optimizer": "Adam", "seed": 0},
      dataMix: [{"name": "GeoNames cities1000, India (CC BY 4.0)", "share": 100}],
      curves: [
        {
          title: "Loss",
          xLabel: "step",
          series: [
            { label: "Training", points: [[1, 2.649], [100, 2.51], [200, 2.278], [300, 2.194], [400, 2.139], [500, 2.099], [600, 2.076], [700, 2.059], [800, 2.036], [900, 2.033], [1000, 2.021], [1100, 2.002], [1200, 1.996], [1300, 1.984], [1400, 1.979], [1500, 1.964], [1600, 1.956], [1700, 1.955], [1800, 1.943], [1900, 1.938], [2000, 1.93], [2100, 1.925], [2200, 1.921], [2300, 1.913], [2400, 1.923], [2500, 1.911], [2600, 1.911], [2700, 1.906], [2800, 1.902], [2900, 1.908], [3000, 1.907], [3100, 1.902], [3200, 1.896], [3300, 1.9], [3400, 1.893], [3500, 1.897], [3600, 1.899], [3700, 1.9], [3800, 1.9], [3900, 1.891], [4000, 1.896]] },
            { label: "India names (held out)", points: [[1, 2.638], [500, 2.138], [1000, 2.095], [1500, 2.075], [2000, 2.064], [2500, 2.06], [3000, 2.057], [3500, 2.055], [4000, 2.055]] },
            { label: "World names (held out)", points: [[1, 2.321], [500, 2.738], [1000, 2.836], [1500, 2.882], [2000, 2.9], [2500, 2.929], [3000, 2.939], [3500, 2.941], [4000, 2.942]] },
          ],
        },
      ],
      findings: [
        { result: "worked", text: "4,000 steps on Indian towns cut perplexity on held-out Indian names from 13.98 to 7.81, in 22 seconds." },
        { result: "failed", text: "It forgot the rest of the world: perplexity on world names got worse, from 10.18 to 18.95." },
      ],
      command: "cd examples/placenames && python run.py finetune --base weights/placenames-base.npz",
    },
    links: {},
    source: "local",
  },
  {
    id: "sumit74184/nutrino",
    name: "Nutrino",
    author: "sumit74184",
    badges: ["coming_soon"],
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
    badges: ["coming_soon"],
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
    badges: ["coming_soon"],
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
    badges: ["coming_soon"],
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
    badges: ["coming_soon"],
    description:
      "Compact decoder-only language model pretrained on 300B tokens of filtered web, code and books.",
    task: "text-generation",
    kind: "base",
    params: "1.1B",
    license: "apache-2.0",
    library: "transformers",
    tags: ["llm", "english", "pretrained"],
    downloads: 0,
    likes: 0,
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
    badges: ["coming_soon"],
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
    downloads: 0,
    likes: 0,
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
    badges: ["coming_soon"],
    description: "Nova fine-tuned with LoRA on permissively licensed Python and TypeScript.",
    task: "text-generation",
    kind: "fine-tuned",
    baseModel: "sumit74184/nova-1.1b",
    datasets: ["bigcode/the-stack-smol"],
    params: "1.1B",
    license: "apache-2.0",
    library: "peft",
    tags: ["code", "lora"],
    downloads: 0,
    likes: 0,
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
    badges: ["coming_soon"],
    description: "ViT-Small fine-tuned to classify 38 plant leaf diseases from field photos.",
    task: "image-classification",
    kind: "fine-tuned",
    baseModel: "google/vit-base-patch16-224",
    datasets: ["plant-village"],
    params: "22M",
    license: "mit",
    library: "transformers",
    tags: ["vision", "agriculture"],
    downloads: 0,
    likes: 0,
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
    badges: ["coming_soon"],
    description: "Whisper Small fine-tuned for Hindi speech recognition on Common Voice.",
    task: "automatic-speech-recognition",
    kind: "fine-tuned",
    baseModel: "openai/whisper-small",
    datasets: ["mozilla-foundation/common_voice_17_0"],
    params: "244M",
    license: "apache-2.0",
    library: "transformers",
    tags: ["speech", "hindi"],
    downloads: 0,
    likes: 0,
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
    badges: ["coming_soon"],
    description: "Sentence embedding model for semantic search, distilled from a larger encoder.",
    task: "sentence-similarity",
    kind: "base",
    params: "33M",
    license: "mit",
    library: "sentence-transformers",
    tags: ["embeddings", "retrieval"],
    downloads: 0,
    likes: 0,
    updatedAt: "2026-06-05",
    benchmarks: [
      { name: "MTEB Avg", score: 58.9, unit: "%" },
      { name: "STS-B", score: 84.3, unit: "%" },
    ],
    links: { huggingface: "https://huggingface.co/sumit74184/minilm-embed-v2" },
    source: "local",
  },
];
