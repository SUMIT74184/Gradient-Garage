import type { MouseEvent } from "react";
import { SECTIONS } from "@/config/sections";
import type { Hub, Selection } from "@/lib/types";

/**
 * Every checkpoint, playground app, corpus and toolkit library has its own page:
 * /checkpoints/owner/name, /playground/…, /corpus/…, /toolkit/…
 * The first segment is the section's anchor id from config/sections.ts, so it never
 * changes when a section is renamed in the admin panel. These four names are also
 * reserved as usernames (api/app/services/repos.py), since profiles live at /<username>.
 */
type ItemType = Selection["type"];

const TYPES: ItemType[] = ["model", "demo", "dataset", "library"];

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function itemHref(type: ItemType, id: string) {
  return `/${SECTIONS[type].id}/${id.split("/").map(encodeURIComponent).join("/")}`;
}

export const selectionHref = (s: Selection) => itemHref(s.type, s.item.id);

/** `/checkpoints/owner/name` → `{ type: "model", id: "owner/name" }`; anything else → null. */
export function parseItemPath(pathname: string): { type: ItemType; id: string } | null {
  const [, section, ...rest] = pathname.split("/");
  const type = TYPES.find((t) => SECTIONS[t].id === section);
  if (!type || !rest.length || rest.some((p) => !p)) return null;
  return { type, id: rest.map(decode).join("/") };
}

/** Joins a catch-all route param back into an item id. */
export const idFromSegments = (segments: string[]) => segments.map(decode).join("/");

export function findSelection(hub: Hub, type: ItemType, id: string): Selection | null {
  const lists = { model: hub.models, dataset: hub.datasets, demo: hub.demos, library: hub.libraries };
  const want = id.toLowerCase();
  const item = (lists[type] as { id: string }[]).find((i) => i.id.toLowerCase() === want);
  return item ? ({ type, item } as Selection) : null;
}

/**
 * onClick for links to item pages: a plain left click runs `open` (the drawer) instead of
 * navigating; Ctrl/⌘/Shift/middle clicks keep the browser's default (new tab, new window).
 */
export function openInPlace(open: () => void) {
  return (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    open();
  };
}
