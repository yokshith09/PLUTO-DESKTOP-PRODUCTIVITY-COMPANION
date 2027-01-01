import { ChartCard } from "@/features/charts/ChartCard";
import { StackedBars } from "@/features/charts/StackedBars";
import { clockTime, formatDuration } from "@/lib/time";

const hour = (h: number) => clockTime(new Date(2026, 0, 5, h % 24).getTime());

/** Which hours of the clock the time fell in, added up over the period. */
export function HoursOfDay({ hourly, days, className }: { hourly: number[]; days: number; className?: string }) {
  const peak = Math.max(0, ...hourly);
  const at = hourly.indexOf(peak);
  return (
    <ChartCard title={days > 1 ? "Busiest hours" : "Screen time by hour"} className={className}
      sentence={peak > 0 ? `Most time fell between ${hour(at)} and ${hour(at + 1)}: ${formatDuration(peak)}${days > 1 ? ` over the ${days} days` : ""}.` : "Nothing recorded yet."}
      how={<p>One column for each hour, midnight on the left. {days > 1 ? "The same hour is added up over all days of the period." : "A full hour at the computer is 1h."}</p>}
      table={{ columns: ["Hour", "Time"], rows: hourly.map((s, h) => [`${hour(h)} to ${hour(h + 1)}`, formatDuration(s)]) }}>
      <StackedBars className="min-h-44 flex-1" ariaLabel="Time in each hour of the day" bars={hourly.map((s, h) => ({
        key: String(h), label: h % 6 === 0 ? hour(h).replace(/:00(?=\s|$)/, "") : "", title: `${hour(h)} to ${hour(h + 1)}`, parts: [{ name: "Time", seconds: s, cls: "bg-primary" }],
      }))} />
    </ChartCard>
  );
}
