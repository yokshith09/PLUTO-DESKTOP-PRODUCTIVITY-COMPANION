import type { FocusSpan, UsageDay, UsageStretch } from "@/ipc";
import { focusPieces } from "@/lib/focusPieces";
import { formatDuration } from "@/lib/time";

export interface FocusFacts {
  /** Seconds with the focus timer, breaks and pauses left out. */
  focused: number;
  sessions: number;
  longest: UsageStretch | null;
  switches: number;
  /** Seconds on the computer in those days. */
  total: number;
  days: number;
}

/** `days` are the recorded days shown; focus sessions are cut to those shown between `first` and `last` (YYYY-MM-DD). */
export function focusFacts(days: readonly UsageDay[], spans: FocusSpan[], first: string, last: string): FocusFacts {
  const pieces = focusPieces(spans).filter((p) => p.day >= first && p.day <= last);
  const length = (s: UsageStretch) => s.ended_at - s.started_at;
  return {
    focused: Math.round(pieces.reduce((n, p) => n + p.ms, 0) / 1000),
    sessions: new Set(pieces.map((p) => p.id)).size,
    longest: days.reduce<UsageStretch | null>((m, d) => (d.longest && (!m || length(d.longest) > length(m)) ? d.longest : m), null),
    switches: days.reduce((n, d) => n + d.switches, 0),
    total: days.reduce((n, d) => n + d.total_seconds, 0),
    days: days.length,
  };
}

/** The average time between two switches, or null when there is too little to say. */
export const betweenSwitches = (f: Pick<FocusFacts, "total" | "switches">): number | null => (f.switches >= 2 ? f.total / f.switches : null);

export function focusSentence(f: FocusFacts): string {
  if (!f.longest) return "Nothing recorded yet.";
  const stretch = `Your longest stretch without leaving an app was ${formatDuration((f.longest.ended_at - f.longest.started_at) / 1000)}, in ${f.longest.app}.`;
  const every = betweenSwitches(f);
  return every === null ? stretch : `${stretch} You changed apps about every ${formatDuration(Math.max(60, every))}.`;
}
