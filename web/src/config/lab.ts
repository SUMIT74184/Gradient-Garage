/** The Lab's pages, in the order the navigation shows them. */
export const LAB_PAGES = [
  { href: "/lab/live", label: "Live training", text: "Watch loss, load and notes while a model trains, and guess where it ends up." },
  { href: "/lab/failures", label: "Failure log", text: "What didn't work, and why, across every training run." },
  { href: "/lab/reproduced", label: "Reproduced scores", text: "Run the same command yourself and check our numbers." },
  { href: "/lab/blind-test", label: "Blind test", text: "Did the fine-tune help? Pick the better output without knowing which is which." },
  { href: "/lab/browser", label: "In your browser", text: "Small models that run on your own device, with nothing uploaded." },
  { href: "/lab/indic", label: "Indian languages", text: "Speech recognition compared across 12 Indian languages, with sources." },
] as const;
