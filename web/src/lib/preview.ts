import type { Badge, MLModel } from "@/lib/types";

/**
 * "Coming soon" items are still being trained or built, so the scores, training reports and other
 * numbers they carry are samples that show what the page will look like. They must be labelled
 * wherever they appear, and never ranked, logged as findings or put on share cards.
 */
export const isPreview = (item: { badges?: Badge[] }) => !!item.badges?.includes("coming_soon");

/** The models whose scores were really measured. */
export const measuredOnly = (models: MLModel[]) => models.filter((m) => !isPreview(m));

/** A public count, or a dash while the item isn't out and there is nothing to count. */
export const countOf = (item: { badges?: Badge[] }, n: number, format: (n: number) => string) => (isPreview(item) ? "—" : format(n));
