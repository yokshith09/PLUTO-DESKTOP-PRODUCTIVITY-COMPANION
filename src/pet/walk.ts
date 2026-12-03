/**
 * Walking while the pet follows the pointer, like the website's guide pet (owner 2026-12-03):
 * fast enough sideways and it walks that way; slow or still and it stands. Pure, tested on its own.
 */
export type Walk = "right" | "left" | null;
/** Pixels per millisecond sideways that count as walking (the website uses 0.12 CSS px/ms). */
export const WALK_SPEED = 0.12;

export function walkFrom(dx: number, dtMs: number, scale = 1): Walk {
  if (dtMs <= 0) return null;
  const speed = Math.abs(dx / scale) / dtMs;
  if (speed <= WALK_SPEED) return null;
  return dx > 0 ? "right" : "left";
}
