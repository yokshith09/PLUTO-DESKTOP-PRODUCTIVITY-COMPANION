import { formatDuration } from "@/lib/time";
import type { AppTotal } from "./parts";

/** Under this, two amounts are "about the same": the exact minute would say more than Pluto knows. */
const SAME = 600;

export interface Usual { seconds: number; /** How many days it is the average of. */ days: number }

export interface SentenceFacts {
  total: number;
  /** Seconds with the focus timer; 0 leaves it out. */
  focused: number;
  top: AppTotal | undefined;
  /** "Friday", when `usual` is given. */
  weekday: string;
  usual: Usual | null;
  /** Today is compared with the same time of day, a finished day with whole days. */
  finished: boolean;
}

/** A day in a sentence. A comparison appears only when there is a usual to compare with. */
export function daySentence(f: SentenceFacts): string {
  if (f.total <= 0) return f.finished ? "Nothing was recorded on this day." : "Nothing recorded yet today.";
  const focus = f.focused >= 60 ? `, ${formatDuration(f.focused)} focused` : "";
  const top = f.top ? ` Most in ${f.top.app} (${formatDuration(f.top.seconds)}).` : "";
  let compare = "";
  if (f.usual) {
    const by = f.finished ? "" : " by this time";
    const diff = f.total - f.usual.seconds;
    compare = Math.abs(diff) < SAME
      ? ` About the same as your usual ${f.weekday}${by}.`
      : ` In all, ${formatDuration(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than your usual ${f.weekday}${by}.`;
  }
  return `${formatDuration(f.total)} on the computer${focus}.${top}${compare}`;
}

/** Several days in a sentence; the average is over the days that have time. */
export function rangeSentence(f: { total: number; focused: number; top: AppTotal | undefined; days: number; tracked: number }): string {
  if (f.total <= 0) return `Nothing was recorded in the last ${f.days} days.`;
  const focus = f.focused >= 60 ? `, ${formatDuration(f.focused)} focused` : "";
  const each = f.tracked > 1 ? ` That is about ${formatDuration(f.total / f.tracked)} on each of the ${f.tracked} days with time.` : "";
  return `${formatDuration(f.total)} on the computer in the last ${f.days} days${focus}.${f.top ? ` Most in ${f.top.app} (${formatDuration(f.top.seconds)}).` : ""}${each}`;
}
