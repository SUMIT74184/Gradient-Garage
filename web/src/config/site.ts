export const site = {
  name: "Gradient Garage",
  /** Short mark shown in the logo square */
  mark: "gg",
  tagline: "Open-source models, fine-tunes and benchmarks.",
  author: "Sumit",
  authorRole: "ML engineer and creator of Gradient Garage",
  /** Your Hugging Face username or org. Models are pulled live from it when set. */
  hfUsername: process.env.HF_USERNAME ?? "",
  githubUrl: process.env.NEXT_PUBLIC_GITHUB_URL ?? "https://github.com",
  license: "MIT",
  /** Scrolling notice above the header on public pages; set `show: false` once things are published.
   * Bump `id` when the text changes, so visitors who closed the old one see the new one. */
  devNotice: {
    show: true,
    id: "pipeline-2026-12",
    items: [
      "Gradient Garage is in active development",
      "Checkpoints, datasets and apps marked Coming soon are still in the training pipeline",
      "Their Hugging Face and GitHub links go live as each one ships",
      "Benchmarks and training reports shown for them are previews",
    ],
  },
};
