import type { UsageSpan } from "@/ipc";
import { byCategory } from "./parts";

/** A gap this long is a break: the same 10 minutes after which Pluto calls you away. */
export const AWAY_MS = 600_000;
const HOUR = 3_600_000;

export interface Block {
  kind: "time";
  start: number;
  end: number;
  /** The category with the most time in it; the block's colour. */
  category: string;
  seconds: number;
  /** What was in front, longest first: one app, or several when each was too short to draw. */
  items: { name: string; category: string; seconds: number }[];
  /** The app, when the block is only one. */
  app: string | null;
}
export interface Gap { kind: "away"; start: number; end: number }
export type Mark = Block | Gap;

function block(spans: UsageSpan[]): Block {
  const names = new Map<string, { name: string; category: string; seconds: number }>();
  for (const s of spans) {
    const name = s.site ? `${s.site} in ${s.app}` : s.app;
    const it = names.get(`${name}|${s.category}`) ?? { name, category: s.category, seconds: 0 };
    it.seconds += (s.ended_at - s.started_at) / 1000;
    names.set(`${name}|${s.category}`, it);
  }
  const items = [...names.values()].sort((a, b) => b.seconds - a.seconds);
  const app = spans[0]?.app ?? "";
  return {
    kind: "time", start: spans[0]?.started_at ?? 0, end: spans[spans.length - 1]?.ended_at ?? 0, items,
    seconds: items.reduce((n, i) => n + i.seconds, 0),
    category: byCategory(items.map((i) => ({ app: i.name, category: i.category, seconds: i.seconds })))[0]?.[0] ?? "Other",
    app: spans.every((s) => s.app === app) ? app : null,
  };
}

/**
 * Stretches as blocks wide enough to see and point at. Next to each other in one app and category,
 * they are one block. Pieces shorter than `min` ms are gathered into one block that lists what is
 * in it, so nothing disappears; breaks of 10 minutes or more are marks of their own.
 */
export function marks(spans: readonly UsageSpan[], min: number): Mark[] {
  const out: Mark[] = [];
  let run: UsageSpan[] = [];
  let long = false;
  let last = -Infinity;
  const flush = () => { if (run.length) out.push(block(run)); run = []; };
  // First join what is one stretch, so its real length decides how it is drawn.
  const joined: UsageSpan[][] = [];
  for (const s of spans) {
    const group = joined[joined.length - 1];
    const prev = group?.[group.length - 1];
    if (group && prev && prev.app === s.app && prev.category === s.category && s.started_at - prev.ended_at < min) group.push(s);
    else joined.push([s]);
  }
  for (const group of joined) {
    const start = group[0]?.started_at ?? 0;
    const end = group[group.length - 1]?.ended_at ?? start;
    const isLong = end - start >= min;
    if (run.length && (isLong || long || start - last >= min)) flush();
    if (last > -Infinity && start - last >= AWAY_MS) { flush(); out.push({ kind: "away", start: last, end: start }); }
    run.push(...group);
    long = isLong;
    last = end;
  }
  flush();
  return out;
}

export interface Axis { start: number; end: number; ticks: number[] }

/**
 * The hours one day is drawn over: from the hour of the first activity to the end of the hour of
 * the last. Ticks are real moments on round clock hours, so a day of 23 or 25 hours reads right.
 */
export function dayAxis(first: number, last: number): Axis {
  const a = new Date(first); a.setMinutes(0, 0, 0);
  const start = a.getTime();
  const b = new Date(last); if (b.getMinutes() || b.getSeconds() || b.getMilliseconds()) b.setMinutes(60, 0, 0);
  const end = Math.max(b.getTime(), start + HOUR);
  const hours = (end - start) / HOUR;
  const every = hours <= 8 ? 1 : hours <= 14 ? 2 : 3;
  const ticks: number[] = [];
  for (let t = start; t <= end; t += HOUR) if (new Date(t).getHours() % every === 0) ticks.push(t);
  return { start, end, ticks };
}

/** Minutes on the clock since midnight. Several days share one axis by what the clock said. */
export const clockMinutes = (ms: number) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };

/** Where a mark sits on a shared clock axis, in % of it. A mark ending at midnight reaches 24:00. */
export function onClock(m: { start: number; end: number }, axis: { from: number; to: number }): { left: number; width: number } {
  const a = clockMinutes(m.start);
  const b = clockMinutes(m.end);
  const endsNextDay = new Date(m.end).getDate() !== new Date(m.start).getDate();
  // When the clocks go back an hour is lived twice; the mark then keeps its real length.
  const to = endsNextDay ? 1440 : b >= a ? b : Math.min(1440, a + (m.end - m.start) / 60_000);
  const span = axis.to - axis.from;
  return { left: ((a - axis.from) / span) * 100, width: ((to - a) / span) * 100 };
}

/** The whole hours that hold every mark, for a shared clock axis. */
export function clockAxis(ms: readonly { start: number; end: number }[]): { from: number; to: number; ticks: number[] } {
  if (ms.length === 0) return { from: 540, to: 1080, ticks: [540, 720, 900, 1080] };
  const whole = { from: 0, to: 100 };
  const from = Math.floor(Math.min(...ms.map((m) => onClock(m, whole).left)) / 60) * 60;
  const to = Math.max(from + 60, Math.ceil(Math.max(...ms.map((m) => { const p = onClock(m, whole); return p.left + p.width; })) / 60) * 60);
  const hours = (to - from) / 60;
  const every = (hours <= 8 ? 1 : hours <= 14 ? 2 : 3) * 60;
  const ticks: number[] = [];
  for (let t = Math.ceil(from / every) * every; t <= to; t += every) ticks.push(t);
  return { from, to, ticks };
}

/** "First activity 8:30 AM, last 6:15 PM, away for 1h 20m in 3 breaks." */
export function awaySeconds(ms: readonly Mark[]): { seconds: number; breaks: number } {
  const gaps = ms.filter((m) => m.kind === "away");
  return { seconds: gaps.reduce((n, g) => n + (g.end - g.start) / 1000, 0), breaks: gaps.length };
}
