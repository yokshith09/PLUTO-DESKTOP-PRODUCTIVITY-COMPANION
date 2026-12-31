import { useState, type KeyboardEvent } from "react";

/** How far each key moves along the marks. */
export type Moves = Partial<Record<"ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown", number>>;
const ALONG: Moves = { ArrowLeft: -1, ArrowRight: 1 };

/** Where a key press lands: the arrows by `moves`, Home and End to the ends; null when the key does nothing here. */
export function nextMark(key: string, active: number | null, count: number, moves: Moves = ALONG): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const by = moves[key as keyof Moves];
  if (by === undefined) return null;
  if (active === null) return count - 1;
  const to = active + by;
  return to < 0 || to >= count ? active : to;
}

/**
 * One stop for the Tab key per chart; inside it the arrow keys walk the marks and show the same
 * details as hovering. Focus starts on the newest mark (the last one).
 */
export function useMarks(count: number, moves?: Moves) {
  const [active, setActive] = useState<number | null>(null);
  return {
    active: active !== null && active < count ? active : null,
    setActive,
    plot: {
      tabIndex: 0,
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Escape") return setActive(null);
        const to = nextMark(e.key, active, count, moves);
        if (to === null) return;
        e.preventDefault();
        setActive(to);
      },
      onFocus: () => setActive((a) => a ?? (count > 0 ? count - 1 : null)),
      onBlur: () => setActive(null),
      onPointerLeave: () => setActive(null),
    },
  };
}
