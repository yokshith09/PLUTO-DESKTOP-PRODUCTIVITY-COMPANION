import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ChartTip } from "./ChartTip";
import { countTicks, timeTicks } from "./scale";
import { useMarks } from "./useMarks";

export interface StackedBar {
  key: string;
  label: string;
  title: string;
  /** Pieces from the bottom up, each with the colour class it is drawn in; `seconds` is a plain number when `unit` is a count. */
  parts: { name: string; seconds: number; cls: string }[];
  active?: boolean;
}

/**
 * One column per day (or hour), split by category, on one shared scale with an axis in
 * hours. Hover a column, or Tab to the chart and use the arrow keys, to see its exact time and
 * what it is made of.
 */
export function StackedBars({ bars, ariaLabel, className, unit }: { bars: StackedBar[]; ariaLabel: string; className?: string; /** What is counted ("done"), when it isn't time. */ unit?: string }) {
  const totals = bars.map((b) => b.parts.reduce((n, p) => n + p.seconds, 0));
  const ticks = (unit ? countTicks : timeTicks)(Math.max(0, ...totals));
  const text = (n: number) => (unit ? `${n} ${unit}` : formatDuration(n));
  const max = ticks[ticks.length - 1] || 1;
  const { active, setActive, plot } = useMarks(bars.length);
  const on = active === null ? null : bars[active];
  // Labels thin out before they would touch; the newest day always keeps its own.
  const every = bars.length > 16 && bars.every((b) => b.label) ? 2 : 1;
  return (
    <div className={cn("flex min-h-0 gap-2", className)}>
      <div aria-hidden className="relative mb-5 w-10 shrink-0 whitespace-nowrap text-right text-[10px] tabular-nums text-muted-foreground">
        {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / max) * 100}%` }}>{t === 0 ? "0" : unit ? t : formatDuration(t)}</span>)}
      </div>
      <div {...plot} role="group" aria-roledescription="chart" aria-label={`${ariaLabel}. Use the arrow keys to read each column.`} className="relative flex min-w-0 flex-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-5 top-0">
          {ticks.map((t) => <span key={t} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${(t / max) * 100}%` }} />)}
        </div>
        {bars.map((b, i) => {
          const total = totals[i] ?? 0;
          const parts = b.parts.filter((p) => p.seconds > 0);
          return (
            <div key={b.key} data-column={b.key} onPointerEnter={() => setActive(i)} className="relative flex min-w-0 flex-1 flex-col items-center">
              <span aria-hidden className={cn("absolute inset-x-px bottom-5 top-0 rounded", active === i && "bg-foreground/5")} />
              <div className="relative flex w-[72%] max-w-6 flex-1 items-end">
                {/* A gap of the card's colour between pieces, the rounded end only on top. */}
                <div className="flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-t" style={{ height: `${(total / max) * 100}%`, minHeight: total > 0 ? 2 : 0 }}>
                  {parts.map((p) => <span key={p.name} data-part={p.name} className={cn("min-h-px w-full", p.cls)} style={{ flex: `${p.seconds} 0 0px` }} />)}
                </div>
              </div>
              <span aria-hidden className={cn("h-5 whitespace-nowrap pt-1.5 text-[10px] leading-none", b.active ? "font-semibold text-foreground" : "text-muted-foreground")}>{(bars.length - 1 - i) % every === 0 ? b.label : ""}</span>
            </div>
          );
        })}
        {on && active !== null && (
          <ChartTip left={((active + 0.5) / bars.length) * 100} title={on.title} value={text(totals[active] ?? 0)}
            rows={on.parts.length > 1 ? on.parts.filter((p) => p.seconds > 0).map((p) => ({ name: p.name, value: text(p.seconds), cls: p.cls })) : []} />
        )}
      </div>
    </div>
  );
}
