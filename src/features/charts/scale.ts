/** Steps an axis of time can use, in seconds: people read quarters and whole hours, not 27 minutes. */
const STEPS = [60, 300, 900, 1800, 3600, 7200, 10_800, 14_400, 21_600, 43_200, 86_400];

/** Ticks for a count: whole numbers only. */
export function countTicks(max: number, most = 4): number[] {
  if (max <= 0) return [0];
  let step = 1;
  for (let ten = 1; max / step > most; ten *= 10) for (const n of [1, 2, 5]) if (max / step > most) step = n * ten;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** Round ticks for a time axis from 0 to just past `max` (seconds), at most `most` steps. */
export function timeTicks(max: number, most = 4): number[] {
  if (max <= 0) return [0];
  const step = STEPS.find((s) => max / s <= most) ?? Math.ceil(max / most / 86_400) * 86_400;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
