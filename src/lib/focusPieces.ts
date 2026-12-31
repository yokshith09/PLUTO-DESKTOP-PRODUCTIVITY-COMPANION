import type { FocusSpan } from "@/ipc";
import { ymd } from "@/lib/dates";

/** A focus session, or the part of it that falls on one local day. */
export interface FocusPiece {
  id: string;
  taskId: string | null;
  title: string;
  project: string | null;
  /** Local day, YYYY-MM-DD. */
  day: string;
  start: number;
  end: number;
  /** Time counted (pauses left out). */
  ms: number;
  running: boolean;
}

const nextMidnight = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };

/**
 * Focus sessions as pieces of local days, oldest first, with no minute counted twice.
 *
 * Only one session runs at a time, but a clock set back can make two overlap: the later one then
 * counts from where the earlier one ended. A session over midnight is split there. Pluto keeps how
 * long a session was paused, not when, so a session with a pause is spread evenly over its span.
 */
export function focusPieces(spans: FocusSpan[]): FocusPiece[] {
  const out: FocusPiece[] = [];
  let covered = -Infinity;
  for (const s of [...spans].sort((a, b) => a.started_at - b.started_at)) {
    const from = Math.max(s.started_at, covered);
    covered = Math.max(covered, s.ended_at);
    const wall = s.ended_at - s.started_at;
    if (from >= s.ended_at || wall <= 0) continue;
    const rate = Math.min(1, s.worked_ms / wall);
    for (let t = from; t < s.ended_at;) {
      const end = Math.min(s.ended_at, nextMidnight(t));
      out.push({ id: s.id, taskId: s.task_id, title: s.title, project: s.project, day: ymd(new Date(t)), start: t, end, ms: (end - t) * rate, running: s.running });
      t = end;
    }
  }
  return out;
}

/** Milliseconds per local day. */
export function msByDay(pieces: FocusPiece[]): Map<string, number> {
  const by = new Map<string, number>();
  for (const p of pieces) by.set(p.day, (by.get(p.day) ?? 0) + p.ms);
  return by;
}
