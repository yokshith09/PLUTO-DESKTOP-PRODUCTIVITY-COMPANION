import type { UsageDay } from "@/ipc";
import { daysAgo, parseYmd, ymd } from "@/lib/dates";
import { formatDuration } from "@/lib/time";
import { timeLevel, type TimeLevel } from "./monthTime";
import { byApp } from "./parts";

export interface Cell { day: string; seconds: number; level: TimeLevel; topApp: string | null; /** 0 is the oldest week. */ week: number; /** 0 is Monday. */ weekday: number }
export interface HeatGrid { weeks: number; cells: Cell[]; /** The first week that starts in each month. */ months: { week: number; label: string }[]; busiest: Cell | null; tracked: number }

/** Whole weeks, Monday to Sunday, up to and including today. */
export function heatGrid(byDate: ReadonlyMap<string, UsageDay>, weeks: number, today = new Date()): HeatGrid {
  const monday = daysAgo((today.getDay() + 6) % 7, today);
  const start = daysAgo(7 * (weeks - 1), monday);
  const last = ymd(today);
  const days: string[] = [];
  for (let i = 0; i < weeks * 7; i++) { const d = ymd(daysAgo(-i, start)); if (d <= last) days.push(d); }
  const max = Math.max(0, ...days.map((d) => byDate.get(d)?.total_seconds ?? 0));
  const cells = days.map((day, i): Cell => {
    const d = byDate.get(day);
    const seconds = d?.total_seconds ?? 0;
    return { day, seconds, level: timeLevel(seconds, max), topApp: byApp(d?.parts ?? [])[0]?.app ?? null, week: Math.floor(i / 7), weekday: i % 7 };
  });
  const months: HeatGrid["months"] = [];
  let seen = "";
  for (const c of cells) {
    if (c.weekday !== 0 || c.day.slice(0, 7) === seen) continue;
    seen = c.day.slice(0, 7);
    // Too close to the label before it: the first, partly shown month gives way.
    if (months.length === 1 && c.week - (months[0]?.week ?? 0) < 3) months.pop();
    months.push({ week: c.week, label: parseYmd(c.day).toLocaleDateString([], { month: "short" }) });
  }
  const busiest = cells.reduce<Cell | null>((m, c) => (c.seconds > (m?.seconds ?? 0) ? c : m), null);
  return { weeks, cells, months, busiest, tracked: cells.filter((c) => c.seconds > 0).length };
}

const long = (day: string) => parseYmd(day).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });

export function heatSentence(g: HeatGrid, period: string): string {
  if (!g.busiest) return `Nothing recorded in ${period}.`;
  const days = `${g.tracked} ${g.tracked === 1 ? "day" : "days"} with time in ${period}.`;
  return g.tracked < 2 ? days : `${days} The longest was ${long(g.busiest.day)}, at ${formatDuration(g.busiest.seconds)}.`;
}
