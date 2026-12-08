/** /compare?m=owner/a&m=owner/b — up to four checkpoints side by side. */
export const MAX_COMPARE = 4;

export const compareHref = (ids: string[]) =>
  `/compare${ids.length ? "?" : ""}${ids.slice(0, MAX_COMPARE).map((id) => `m=${encodeURIComponent(id)}`).join("&")}`;
