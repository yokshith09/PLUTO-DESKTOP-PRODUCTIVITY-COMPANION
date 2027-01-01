import { ChartCard } from "@/features/charts/ChartCard";
import { StackedBars, type StackedBar } from "@/features/charts/StackedBars";
import { useFocusSpans, useRecentLogs, useUsage } from "@/hooks/usePluto";
import { dayLabel, daysAgo, parseYmd, weekdayNarrow, ymd } from "@/lib/dates";
import { insights } from "./analyticsInsights";
import { CategoryDays } from "./CategoryDays";
import { DayTimeline } from "./DayTimeline";
import { daySentence, rangeSentence } from "./daySentence";
import { Definitions } from "./Definitions";
import { focusFacts } from "./focusFacts";
import { FocusExplained } from "./FocusExplained";
import { HoursOfDay } from "./HoursOfDay";
import { byApp, byCategory } from "./parts";
import { TodaySummary } from "./TodaySummary";
import { useHistory, useUntilNow } from "./useHistory";
import { compareWeek, notEnough, usualDay } from "./usual";
import { UsualCompare } from "./UsualCompare";
import { YearMap } from "./YearMap";

/** Fewer days than this say nothing about a pattern, so the per-day chart always shows at least two weeks unless a week is chosen. */
const FEWEST_DAYS = 14;

/** Time, analysed (FR-115): what happened in a sentence, the day in order, focus, categories and what is usual. All from local data. */
export function TimeAnalytics({ from, to, days, tracking }: { from: number; to: number; days: number; tracking: boolean }) {
  const now = new Date();
  const today = ymd(now);
  const { data: usage } = useUsage(from, to);
  // The period just before, the same length, to compare with.
  const { data: before } = useUsage(daysAgo(days, new Date(from)).getTime(), from);
  const { data: focus } = useFocusSpans(from, to);
  const { byDate, isPending } = useHistory(tracking);
  const until = useUntilNow(tracking);
  const logs = useRecentLogs(30);

  const last = daysAgo(1, new Date(to));
  const shown = Array.from({ length: days }, (_, i) => ymd(daysAgo(days - 1 - i, last)));
  const recorded = shown.flatMap((d) => byDate.get(d) ?? []);
  const total = usage?.total_seconds ?? 0;
  const parts = usage?.parts ?? [];
  const [top] = byApp(parts);
  const facts = focusFacts(recorded, focus ?? [], shown[0] ?? "", shown[shown.length - 1] ?? "");
  const single = days === 1;
  const isToday = single && shown[0] === today;
  const weekday = last.toLocaleDateString([], { weekday: "long" });
  const usual = !single || (isToday && !until) ? null : usualDay(byDate, last, isToday ? until : null);
  const sentence = !usage ? "Reading your time." : single
    ? daySentence({ total, focused: facts.focused, top, weekday, usual, finished: !isToday })
    : rangeSentence({ total, focused: facts.focused, top, days, tracked: recorded.length });

  // The period before is compared only when Pluto was already recording at its start.
  const firstDay = [...byDate.keys()].sort()[0];
  const beforeCounts = !!firstDay && firstDay <= ymd(daysAgo(days, new Date(from)));
  const hourly = usage?.hourly_seconds ?? new Array<number>(24).fill(0);
  // Today isn't over, so it is not set against a whole day before it.
  const extra = isToday || !tracking ? [] : insights({
    total, prevTotal: beforeCounts ? (before?.total_seconds ?? 0) : 0, days, categories: byCategory(parts),
    hourly: [], // the hours have a chart with its own sentence
    perDay: shown.map((d) => ({ date: parseYmd(d), seconds: byDate.get(d)?.total_seconds ?? 0 })),
  });
  const why = notEnough(byDate, now);
  const week = tracking && until ? compareWeek(byDate, now, until) : null;
  const perDay = days >= 7 ? shown : Array.from({ length: FEWEST_DAYS }, (_, i) => ymd(daysAgo(FEWEST_DAYS - 1 - i, last)));

  const inRange = logs.filter(({ date }) => date.getTime() >= from && date.getTime() < to);
  const done = inRange.reduce((n, d) => n + (d.log?.snapshot.stats.completed_count ?? 0), 0);
  const planned = inRange.reduce((n, d) => n + (d.log?.snapshot.stats.planned_count ?? 0), 0);
  const tasks: StackedBar[] = shown.map((day) => {
    const date = parseYmd(day);
    const n = logs.find((l) => ymd(l.date) === day)?.log?.snapshot.stats.completed_count ?? 0;
    return { key: day, label: days > 7 ? String(date.getDate()) : weekdayNarrow(date), title: dayLabel(date), parts: [{ name: "Done", seconds: n, cls: "bg-primary" }] };
  });

  return (
    <div className="space-y-4" data-testid="time-analytics">
      <TodaySummary usage={tracking ? usage : undefined} sentence={sentence} facts={extra} tracking={tracking} from={from} to={to}
        note={tracking && single && total > 0 && !usual && !isPending && (!isToday || until) ? `Not compared with a usual ${weekday} yet: that needs two ${weekday}s with time in the last four weeks.` : null} />
      <DayTimeline from={from} to={to} tracking={tracking} />
      <div className="grid gap-4 xl:grid-cols-2">
        <FocusExplained facts={facts} single={single} />
        <HoursOfDay hourly={tracking ? hourly : []} days={days} />
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <CategoryDays className="xl:col-span-7" byDate={byDate} days={perDay} />
        <UsualCompare className="xl:col-span-5" week={week} why={why} />
      </div>
      <YearMap byDate={byDate} />
      {days > 1 && (
        <ChartCard title="Tasks completed"
          sentence={planned > 0 ? `${done} of ${planned} planned tasks done in the last ${days} days.` : `${done} ${done === 1 ? "task" : "tasks"} done in the last ${days} days.`}
          how={<p>One column for each day, by the number of tasks you finished. Planned means it was on that day’s list; a task moved from day to day counts on each.</p>}
          table={{ columns: ["Day", "Done"], rows: tasks.map((b) => [b.title, String(b.parts[0]?.seconds ?? 0)]) }}>
          <StackedBars bars={tasks} unit="done" className="h-40" ariaLabel="Tasks completed per day" />
        </ChartCard>
      )}
      <Definitions />
    </div>
  );
}
