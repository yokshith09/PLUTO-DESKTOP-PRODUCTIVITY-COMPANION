import type { UsageDay, UsagePart } from "@/ipc";
import { daysAgo, daysBetween, parseYmd, ymd } from "@/lib/dates";
import { formatDuration } from "@/lib/time";
import { changeLabel } from "./analyticsInsights";
import { inOrder } from "./categories";
import type { Usual } from "./daySentence";
import { byCategory } from "./parts";

/**
 * What is usual for this person, from their own last four weeks and nothing else. Without enough
 * of them there is no usual, and nothing is compared.
 */
export const WEEKS_BACK = 4;
export const NEEDED = 2;

const mondayOf = (d: Date) => daysAgo((d.getDay() + 6) % 7, d);

/** The same weekday in the four weeks before `day`, newest first. */
export const sameWeekdays = (day: Date): string[] => Array.from({ length: WEEKS_BACK }, (_, i) => ymd(daysAgo(7 * (i + 1), day)));

/** The same clock time on another day. Built from the calendar, so a clock change moves nothing. */
export const sameClock = (day: string, now: Date): number => {
  const d = parseYmd(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), now.getHours(), now.getMinutes()).getTime();
};

/**
 * The average of the same weekday in the last four weeks. A day with nothing recorded at all says
 * nothing about what is usual (Pluto may have been closed), so it is left out. `until` holds each
 * of those days' time up to this time of day, when the day being compared isn't over.
 */
export function usualDay(byDate: ReadonlyMap<string, UsageDay>, day: Date, until: ReadonlyMap<string, readonly UsagePart[]> | null): Usual | null {
  const days = sameWeekdays(day).filter((d) => byDate.has(d) && (!until || until.has(d)));
  if (days.length < NEEDED) return null;
  const seconds = (d: string) => until ? (until.get(d) ?? []).reduce((n, p) => n + p.seconds, 0) : (byDate.get(d)?.total_seconds ?? 0);
  return { seconds: Math.round(days.reduce((n, d) => n + seconds(d), 0) / days.length), days: days.length };
}

export interface WeekCompare {
  /** Full weeks the usual is the average of (2 to 4). */
  weeks: number;
  total: number;
  usualTotal: number;
  rows: { category: string; seconds: number; usual: number }[];
}

/**
 * This week so far against the same part of the last four weeks, per category: Monday up to this
 * weekday, and that last day up to this time of day. A week counts when recording had started by
 * its Monday and it has something in it.
 */
export function compareWeek(byDate: ReadonlyMap<string, UsageDay>, now: Date, until: ReadonlyMap<string, readonly UsagePart[]>): WeekCompare | null {
  const first = [...byDate.keys()].sort()[0];
  if (!first) return null;
  const today = ymd(now);
  const monday = mondayOf(now);
  const into = daysBetween(ymd(monday), today);
  const partsOf = (start: Date): UsagePart[] => Array.from({ length: into + 1 }, (_, i) => {
    const day = ymd(daysAgo(-i, start));
    if (day === today) return byDate.get(day)?.parts ?? [];
    return i === into ? [...(until.get(day) ?? [])] : (byDate.get(day)?.parts ?? []);
  }).flat();
  const weeks = Array.from({ length: WEEKS_BACK }, (_, i) => daysAgo(7 * (i + 1), monday)).filter((start) =>
    ymd(start) >= first && Array.from({ length: 7 }, (_, i) => ymd(daysAgo(-i, start))).some((d) => byDate.has(d)));
  if (weeks.length < NEEDED) return null;

  const mine = new Map(byCategory(partsOf(monday)));
  const past = new Map(byCategory(weeks.flatMap(partsOf)));
  const rows = inOrder([...mine.keys(), ...past.keys()])
    .map((category) => ({ category, seconds: mine.get(category) ?? 0, usual: Math.round((past.get(category) ?? 0) / weeks.length) }))
    .filter((r) => r.seconds >= 60 || r.usual >= 60);
  return {
    weeks: weeks.length, rows,
    total: rows.reduce((n, r) => n + r.seconds, 0),
    usualTotal: rows.reduce((n, r) => n + r.usual, 0),
  };
}

/** How big the difference is, in time first; a percentage only of a usual big enough to mean something. */
export function changeText(seconds: number, usual: number): string {
  if (usual < 60) return seconds < 60 ? "none" : "new this week";
  const diff = seconds - usual;
  if (Math.abs(diff) < 300) return "about the same";
  const pct = usual >= 600 ? changeLabel(seconds, usual) : null;
  return `${formatDuration(Math.abs(diff))} ${diff > 0 ? "more" : "less"}${pct ? ` (${pct})` : ""}`;
}

export function weekSentence(w: WeekCompare): string {
  const all = changeText(w.total, w.usualTotal);
  const start = all === "about the same"
    ? `${formatDuration(w.total)} so far this week, about the same as usual at this point.`
    : all === "new this week" || all === "none" ? `${formatDuration(w.total)} so far this week.`
    : `${formatDuration(w.total)} so far this week, ${formatDuration(Math.abs(w.total - w.usualTotal))} ${w.total > w.usualTotal ? "more" : "less"} than usual at this point.`;
  const biggest = [...w.rows].sort((a, b) => Math.abs(b.seconds - b.usual) - Math.abs(a.seconds - a.usual))[0];
  if (!biggest || w.rows.length < 2 || Math.abs(biggest.seconds - biggest.usual) < 600) return start;
  return `${start} The biggest change is ${biggest.category}, ${formatDuration(Math.abs(biggest.seconds - biggest.usual))} ${biggest.seconds > biggest.usual ? "more" : "less"}.`;
}

/** Why there is no comparison yet, with how much there is. */
export function notEnough(byDate: ReadonlyMap<string, UsageDay>, now: Date): string {
  const n = byDate.size;
  const first = [...byDate.keys()].sort()[0];
  const have = n === 0 ? "Pluto has nothing recorded yet" : `Pluto has ${n} ${n === 1 ? "day" : "days"} so far`;
  if (!first) return `${have}. What is usual for you shows after two full weeks, Monday to Sunday.`;
  // The first Monday recording was on for, plus two weeks.
  const start = parseYmd(first);
  const monday = mondayOf(start);
  const ready = daysAgo(-14, ymd(monday) === first ? monday : daysAgo(-7, monday));
  if (ready <= now) return `${have}. There is too little in the last four weeks to say what is usual.`;
  return `${have}. What is usual for you needs two full weeks, so this starts on ${ready.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.`;
}
