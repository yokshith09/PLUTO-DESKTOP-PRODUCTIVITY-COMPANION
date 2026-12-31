import { ChartCard } from "@/features/charts/ChartCard";
import { clockTime, formatDuration } from "@/lib/time";
import { betweenSwitches, focusSentence, type FocusFacts } from "./focusFacts";

const day = (ms: number) => new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

/** Three numbers about focus, each with what it means. There is no score. */
export function FocusExplained({ facts, single, className }: { facts: FocusFacts; single: boolean; className?: string }) {
  const { longest } = facts;
  const every = betweenSwitches(facts);
  const rows = [
    {
      name: "Focus time", value: facts.focused > 0 ? formatDuration(facts.focused) : "None",
      sub: facts.focused > 0 ? `${facts.sessions} ${facts.sessions === 1 ? "session" : "sessions"} with the focus timer` : "no focus timer in this period",
      means: "Time the focus timer ran, without breaks and pauses. Pluto doesn’t guess focus from which app is open.",
    },
    {
      name: "Longest stretch", value: longest ? formatDuration((longest.ended_at - longest.started_at) / 1000) : "None",
      sub: longest ? `in ${longest.app}, ${single ? "" : `${day(longest.started_at)}, `}${clockTime(longest.started_at)} to ${clockTime(longest.ended_at)}` : "nothing recorded",
      means: "The longest time in one app without leaving it. A look at something else for less than a minute doesn’t end it.",
    },
    {
      name: "App switches", value: String(facts.switches),
      sub: every === null ? "too few to say how often" : `about every ${formatDuration(Math.max(60, every))}${facts.days > 1 ? `, ${Math.round(facts.switches / facts.days)} a day` : ""}`,
      means: "How often another app came to the front. Coming back after 10 minutes or more away is not a switch.",
    },
  ];
  return (
    <ChartCard title="Focus, explained" className={className} sentence={focusSentence(facts)}
      how={<p>Three separate counts. They are not added into a score, and more or fewer switches is not good or bad by itself: checking a manual while you code is a switch too.</p>}
      table={{ columns: ["Count", "Value", "Detail"], rows: rows.map((r) => [r.name, r.value, r.sub]) }}>
      <dl className="divide-y border-t">
        {rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 last:pb-0">
            <dt className="text-[13px] font-medium">{r.name}</dt>
            <dd className="text-right text-[17px] font-semibold leading-5 tabular-nums">{r.value}</dd>
            <dd className="col-span-2 mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground"><span className="text-foreground/85">{r.sub.charAt(0).toUpperCase() + r.sub.slice(1)}.</span> {r.means}</dd>
          </div>
        ))}
      </dl>
    </ChartCard>
  );
}
