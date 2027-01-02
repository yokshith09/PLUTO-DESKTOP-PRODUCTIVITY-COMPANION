import { ymd } from "@/lib/dates";
import { HISTORY_DAYS, type RoutineState } from "./routine";

/**
 * The routine tracker's numbers (FR-114, U-8; owner 2026-11-04: show what is missed most, but
 * appreciate and motivate, never disappoint). Pure functions over the stored state; every line of
 * words here is encouraging by construction: it names what went well, and what to do next, never a failure.
 */
export interface DayStat {
  day: string;
  /** Ids of the routines planned that day, or null when that day was not recorded (before the tracker, or a day Pluto was closed). */
  planned: string[] | null;
  done: string[];
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const LONG_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export const shiftDay = (day: string, n: number): string => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

/** Locale-independent short date, e.g. "Tue 29 Dec". */
export function shortDayLabel(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  return `${SHORT_DAYS[d.getDay()] ?? ""} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()] ?? ""}`;
}

/** Locale-independent month heading, e.g. "November 2026". */
export function monthTitle(month: string): string {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return `${LONG_MONTHS[m - 1] ?? ""} ${y}`;
}

/** Every calendar day YYYY-MM-DD in the given month (accepts "YYYY-MM" or "YYYY-MM-DD"). */
export function monthDays(month: string): string[] {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  const prefix = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
  return Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);
}

/** Shift a "YYYY-MM" month key by `n` months. */
export function shiftMonth(month: string, n: number): string {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export interface YearCell { day: string; week: number; row: number }
export interface YearGrid {
  weekCount: number;
  days: string[];
  cells: YearCell[];
  months: { week: number; label: string }[];
}

/** Every kept day (HISTORY_DAYS of them) and `today`, in Monday-first week columns (no future days). */
export function yearWeeks(today: string): YearGrid {
  const start = shiftDay(today, -HISTORY_DAYS);
  const lead = (new Date(`${start}T12:00:00`).getDay() + 6) % 7;
  const days: string[] = [];
  const cells: YearCell[] = [];
  let cur = start;
  let i = lead;
  while (cur <= today) {
    days.push(cur);
    cells.push({ day: cur, week: Math.floor(i / 7), row: i % 7 });
    cur = shiftDay(cur, 1);
    i += 1;
  }
  const months: { week: number; label: string }[] = [];
  let seen = "";
  for (const c of cells) {
    if (c.row !== 0 || c.day.slice(0, 7) === seen) continue;
    seen = c.day.slice(0, 7);
    // Too close to the next label: drop the first, partly shown month.
    if (months.length === 1 && c.week - (months[0]?.week ?? 0) < 3) months.pop();
    months.push({ week: c.week, label: SHORT_MONTHS[Number(c.day.slice(5, 7)) - 1] ?? "" });
  }
  const lastCell = cells[cells.length - 1];
  return { weekCount: lastCell ? lastCell.week + 1 : 0, days, cells, months };
}

/** Longest run of consecutive done days within the ordered `days` list (ignores future days). */
export function longestRun(s: RoutineState, id: string, days: readonly string[], today: string): number {
  let best = 0;
  let cur = 0;
  for (const d of days) {
    if (d > today) break;
    if (dayStat(s, d, today).done.includes(id)) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
}

/** Locale-independent tooltip and accessible label for one habit day dot or square. */
export function habitDayLabel(
  title: string,
  day: string,
  today: string,
  done: boolean,
  reason: string | undefined,
  interactive: boolean,
): string {
  const head = `${title}, ${shortDayLabel(day)}`;
  if (day > today) return `${head}: still to come`;
  if (done) return interactive ? `${head}: done. Press to undo.` : `${head}: done`;
  if (day === today) return interactive ? `${head}: still open today. Press to tick.` : `${head}: still open today`;
  const note = reason ? `, ${reason}` : "";
  return interactive ? `${head}: not done${note}. Press to tick.` : `${head}: not done${note}`;
}

export function dayStat(s: RoutineState, day: string, today: string): DayStat {
  if (day === today) return { day, planned: [...new Set([...s.items.map((i) => i.id), ...s.done])], done: s.done };
  if (day > today) return { day, planned: null, done: [] };
  return { day, planned: s.planned[day] ?? null, done: s.history[day] ?? [] };
}

export const nameOf = (s: RoutineState, id: string): string => s.names[id] ?? s.items.find((i) => i.id === id)?.title ?? "A routine";

/** Done and planned counts over `days` days ending on `end`, counting only days that were recorded. */
export function rangeTotals(s: RoutineState, today: string, end: string, days: number): { done: number; planned: number; days: number } {
  let done = 0, planned = 0, counted = 0;
  for (let i = 0; i < days; i++) {
    const st = dayStat(s, shiftDay(end, -i), today);
    if (!st.planned) continue;
    counted += 1;
    planned += st.planned.length;
    done += st.done.filter((id) => st.planned?.includes(id)).length;
  }
  return { done, planned, days: counted };
}

/** The last 7 days (today included) against the 7 before. */
export function weekVsWeek(s: RoutineState, today: string) {
  return { thisWeek: rangeTotals(s, today, today, 7), lastWeek: rangeTotals(s, today, shiftDay(today, -7), 7) };
}

export interface HabitRate { id: string; title: string; done: number; planned: number; rate: number; last7: number }

/** Each current routine over the last 30 days: on how many days it was planned, and on how many done. Strongest first. */
export function habitRates(s: RoutineState, today: string, window = 30): HabitRate[] {
  return s.items
    .map((item) => {
      let done = 0, planned = 0, last7 = 0;
      for (let i = 0; i < window; i++) {
        const st = dayStat(s, shiftDay(today, -i), today);
        if (!st.planned?.includes(item.id)) continue;
        const ticked = st.done.includes(item.id);
        // Today is still open: a routine not ticked yet does not count against you.
        if (i === 0 && !ticked) continue;
        planned += 1;
        if (ticked) { done += 1; if (i < 7) last7 += 1; }
      }
      return { id: item.id, title: item.title, done, planned, rate: planned ? done / planned : 0, last7 };
    })
    .sort((a, b) => b.rate - a.rate || b.planned - a.planned);
}

/** The routine with the most room to grow: enough days to tell, and not already strong. Null when nothing fits. */
export function roomToGrow(rates: readonly HabitRate[]): HabitRate | null {
  const candidates = rates.filter((r) => r.planned >= 5 && r.rate < 0.9);
  return candidates.reduce<HabitRate | null>((low, r) => (!low || r.rate < low.rate ? r : low), null);
}

/** Words for the routine with the most room to grow: a next step, never a fault. */
export function roomLine(r: HabitRate): string {
  return `${r.title} is your next win: ${r.done} of ${r.planned} days so far. One tick today moves it up.`;
}

/** The week in a sentence that only ever lifts you. */
export function weekLine(w: ReturnType<typeof weekVsWeek>): string {
  const { thisWeek: a, lastWeek: b } = w;
  if (a.days === 0) return "A new week of small wins is waiting.";
  if (a.done > b.done && b.days > 0) return `${a.done - b.done} more done than last week. That is real progress.`;
  if (a.done > 0 && b.days === 0) return `${a.done} done this week. This is a great start.`;
  if (a.done > 0) return `${a.done} done this week, and the week is not over. Keep it going.`;
  return "The week is just starting. One tick makes it count.";
}

/** One encouraging line for the top of the tracker. */
export function encouragement(s: RoutineState, today: string): string {
  const n = s.items.length;
  if (n === 0) return "Add a routine to begin. Small things done daily add up.";
  const todayDone = s.done.filter((id) => s.items.some((i) => i.id === id)).length;
  if (todayDone >= n) return `All ${n} done today. What a day.`;
  if (todayDone > 0) return `${todayDone} of ${n} done today. Every tick counts.`;
  const w = weekVsWeek(s, today);
  if (w.thisWeek.done > w.lastWeek.done && w.lastWeek.days > 0) return `You are ahead of last week by ${w.thisWeek.done - w.lastWeek.done}. Keep going.`;
  const best = habitRates(s, today)[0];
  if (best && best.planned >= 5 && best.rate >= 0.6) return `${best.title}: ${best.done} of the last ${best.planned} days. That is real consistency.`;
  return "A fresh day. Pick one routine and tick it; that is a good start.";
}

/** Quick answers offered for "What got in the way?" (all optional; you can also write your own). */
export const REASON_CHOICES = ["Too tired", "Busy day", "Forgot", "Not feeling well", "Travelling", "Needed rest"] as const;

/** The routines planned on a past day and not ticked (today is still open, so it has none). */
export function skippedOn(s: RoutineState, day: string, today: string): string[] {
  if (day >= today) return [];
  const st = dayStat(s, day, today);
  return (st.planned ?? []).filter((id) => !st.done.includes(id));
}

/** Reasons you chose to add over the last `days` days, most often first (same words in any letter case count together). */
export function reasonTotals(s: RoutineState, today: string, days = 30): { reason: string; count: number }[] {
  const tally = new Map<string, { reason: string; count: number }>();
  for (let i = 1; i <= days; i++) {
    const day = shiftDay(today, -i);
    for (const [id, text] of Object.entries(s.reasons[day] ?? {})) {
      if (!skippedOn(s, day, today).includes(id)) continue;
      const key = text.toLowerCase();
      const hit = tally.get(key);
      if (hit) hit.count += 1; else tally.set(key, { reason: text, count: 1 });
    }
  }
  return [...tally.values()].sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

const TIPS: Record<string, string> = {
  "too tired": "Tired days happen. On those days a tiny version still counts: one glass of water, two minutes of stretching.",
  "busy day": "Busy days come in clusters. Pick the one routine that matters most on them and let the rest wait.",
  "forgot": "A reminder time helps with this one. Pluto can nudge you at the hour you pick.",
  "not feeling well": "Rest comes first. Your routines will be here when you are ready.",
  "travelling": "Away from home, a shorter version is plenty.",
  "needed rest": "Rest is part of any good routine.",
};

/** One kind suggestion for the reason you note most. */
export function reasonTip(top: { reason: string } | undefined): string {
  if (!top) return "Add a reason now and then, and Pluto will suggest one small adjustment.";
  return TIPS[top.reason.toLowerCase()] ?? "Thanks for noting that. It helps to see what gets in the way.";
}

/**
 * The Letters look (owner 2026-11-09: "you design this"): one plain sentence about the 7 days shown.
 * Counts only days that were planned and are over (today counts once it is done).
 */
export function lettersLine(s: RoutineState, days: string[], today: string): string {
  const per = s.items.map((item) => {
    let planned = 0;
    let done = 0;
    for (const d of days) {
      const st = dayStat(s, d, today);
      const wasDone = st.done.includes(item.id);
      if (!st.planned?.includes(item.id) || (d === today && !wasDone)) continue;
      planned++;
      if (wasDone) done++;
    }
    return { title: item.title, planned, done };
  });
  const planned = per.reduce((a, r) => a + r.planned, 0);
  const done = per.reduce((a, r) => a + r.done, 0);
  const current = days.includes(today);
  if (planned === 0) return current ? "A fresh start. Tick a routine today and it shows here." : "Nothing was recorded in those days.";
  const best = per.filter((r) => r.planned > 0).sort((a, b) => b.done / b.planned - a.done / a.planned || b.done - a.done || a.title.localeCompare(b.title))[0];
  const head = current ? `Last 7 days: ${done} of ${planned} done.` : `Those 7 days: ${done} of ${planned} done.`;
  return best && best.done > 0 ? `${head} ${best.title} was your steadiest.` : head;
}

// ---------------------------------------------------------------- Habit tracker (owner reference 2026-11-19)

/** The Monday of the week holding `day`, and the seven days Monday to Sunday. */
export function weekDays(day: string): string[] {
  const d = new Date(`${day}T12:00:00`);
  const back = (d.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDay(day, i - back));
}

/** One habit over some days: done, and how many of those days are over or done (days to come do not count against you). */
export function habitDays(s: RoutineState, id: string, days: string[], today: string): { done: number; counted: number } {
  let done = 0;
  let counted = 0;
  for (const d of days) {
    const st = dayStat(s, d, today);
    const ok = st.done.includes(id);
    if (ok) done++;
    if (ok || (d < today && st.planned?.includes(id))) counted++;
  }
  return { done, counted };
}

/** Habits done on each day (for the week chart); days to come are null so the line stops at today. */
export function doneByDay(s: RoutineState, days: string[], today: string): (number | null)[] {
  return days.map((d) => (d > today ? null : dayStat(s, d, today).done.filter((id) => s.items.some((i) => i.id === id) || s.names[id]).length));
}

/** Days in the week with at least one habit done, out of the days so far. */
export function activeDays(s: RoutineState, days: string[], today: string): { active: number; sofar: number } {
  const past = days.filter((d) => d <= today);
  return { active: past.filter((d) => dayStat(s, d, today).done.length > 0).length, sofar: past.length };
}
