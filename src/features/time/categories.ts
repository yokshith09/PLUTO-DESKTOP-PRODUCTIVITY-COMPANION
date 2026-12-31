/**
 * Data-viz colours for time categories; the copper accent stays for UI. A colour always means a
 * category: an app wears its category's colour everywhere, and a browser is split into the
 * categories of its sites. The values are in index.css.
 */
const STYLES: Record<string, { tile: string; bar: string; dot: string }> = {
  Coding: { tile: "bg-cat-coding/20 text-foreground", bar: "bg-cat-coding", dot: "bg-cat-coding" },
  Design: { tile: "bg-cat-design/20 text-foreground", bar: "bg-cat-design", dot: "bg-cat-design" },
  Research: { tile: "bg-cat-research/20 text-foreground", bar: "bg-cat-research", dot: "bg-cat-research" },
  Communication: { tile: "bg-cat-communication/20 text-foreground", bar: "bg-cat-communication", dot: "bg-cat-communication" },
  Notes: { tile: "bg-cat-notes/20 text-foreground", bar: "bg-cat-notes", dot: "bg-cat-notes" },
  Entertainment: { tile: "bg-cat-entertainment/20 text-foreground", bar: "bg-cat-entertainment", dot: "bg-cat-entertainment" },
};
const FALLBACK = { tile: "bg-foreground/10 text-muted-foreground", bar: "bg-foreground/35", dot: "bg-foreground/35" };

export const categoryStyle = (category: string) => STYLES[category] ?? FALLBACK;
export const CATEGORIES = [...Object.keys(STYLES), "Other"] as const;

/** Categories in the one order used everywhere, so a stack always reads the same way. */
export const inOrder = (names: Iterable<string>): string[] => {
  const rank = (c: string) => { const i = (CATEGORIES as readonly string[]).indexOf(c); return i < 0 ? CATEGORIES.length : i; };
  return [...new Set(names)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
};
