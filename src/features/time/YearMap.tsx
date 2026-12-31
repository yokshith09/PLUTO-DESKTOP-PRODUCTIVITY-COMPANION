import { useMemo, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChartCard } from "@/features/charts/ChartCard";
import { ChartTip } from "@/features/charts/ChartTip";
import { useMarks } from "@/features/charts/useMarks";
import type { UsageDay } from "@/ipc";
import { dayLabel, parseYmd } from "@/lib/dates";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { heatGrid, heatSentence } from "./heatmap";
import type { TimeLevel } from "./monthTime";
import { YEAR_WEEKS } from "./useHistory";

/** One colour, stronger with more time. */
const FILL: Record<TimeLevel, string> = { 0: "bg-foreground/[0.07]", 1: "bg-primary/25", 2: "bg-primary/50", 3: "bg-primary/75", 4: "bg-primary" };
const WEEKS = 26;
const MOVES = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

/** A square for every day, a column for every week. */
export function YearMap({ byDate }: { byDate: ReadonlyMap<string, UsageDay> }) {
  const [year, setYear] = useState(false);
  const g = useMemo(() => heatGrid(byDate, year ? YEAR_WEEKS : WEEKS), [byDate, year]);
  const { active, setActive, plot } = useMarks(g.cells.length, MOVES);
  const on = active === null ? null : g.cells[active];
  const period = year ? "the last year" : `the last ${WEEKS} weeks`;
  return (
    <ChartCard title="Days at a glance" sentence={heatSentence(g, period)}
      how={<p>Each square is a day and each column a week, Monday at the top, the newest week on the right. A stronger colour means more time: the four steps are quarters of your longest day shown. Hover a square, or use the arrow keys, for its time and most used app.</p>}
      action={
        <ToggleGroup type="single" value={year ? "year" : "weeks"} onValueChange={(v) => v && setYear(v === "year")} aria-label="How far back">
          <ToggleGroupItem value="weeks" className="h-6">{WEEKS} weeks</ToggleGroupItem>
          <ToggleGroupItem value="year" className="h-6">Year</ToggleGroupItem>
        </ToggleGroup>
      }
      table={g.tracked > 0 ? { columns: ["Day", "Time", "Most used app"], rows: g.cells.filter((c) => c.seconds > 0).reverse().map((c) => [dayLabel(parseYmd(c.day)), formatDuration(c.seconds), c.topApp ?? ""]) } : undefined}>
      <div className="flex gap-2">
        <div aria-hidden className="mt-5 grid shrink-0 grid-rows-7 gap-[3px] text-[10.5px] leading-none text-muted-foreground">
          {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => <span key={i} className="flex items-center">{d}</span>)}
        </div>
        <div className={cn("min-w-0 flex-1", !year && "max-w-[46rem]")}>
          <div aria-hidden className="relative h-5 text-[10.5px] text-muted-foreground">
            {g.months.map((m) => <span key={m.week} className="absolute" style={{ left: `${(m.week / g.weeks) * 100}%` }}>{m.label}</span>)}
          </div>
          <div {...plot} role="group" aria-roledescription="chart" aria-label="Time per day. Use the arrow keys to move between days and weeks."
            className="relative grid grid-flow-col grid-rows-7 gap-[3px] rounded outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card" style={{ gridTemplateColumns: `repeat(${g.weeks}, minmax(0, 1fr))` }}>
            {g.cells.map((c, i) => (
              <span key={c.day} data-day={c.day} data-level={c.level} onPointerEnter={() => setActive(i)}
                className={cn("aspect-square rounded-[3px]", FILL[c.level], active === i && "outline-2 outline-foreground")} />
            ))}
            {on && (
              <div className="pointer-events-none absolute inset-x-0" style={{ top: `${(on.weekday / 7) * 100}%` }}>
                <ChartTip left={((on.week + 0.5) / g.weeks) * 100} title={dayLabel(parseYmd(on.day))} value={on.seconds > 0 ? formatDuration(on.seconds) : "Nothing recorded"} note={on.topApp ? `Most in ${on.topApp}` : undefined} />
              </div>
            )}
          </div>
        </div>
      </div>
      <p aria-hidden className="mt-3 flex items-center gap-1 text-[11.5px] text-muted-foreground">Less{([0, 1, 2, 3, 4] as const).map((l) => <span key={l} className={cn("size-3 rounded-[3px]", FILL[l])} />)}More</p>
    </ChartCard>
  );
}
