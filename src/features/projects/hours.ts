import type { FocusSpan } from "@/ipc";
import { toCsv } from "@/lib/csv";
import { daysAgo, ymd } from "@/lib/dates";
import { focusPieces, msByDay, type FocusPiece } from "@/lib/focusPieces";
import { formatDuration } from "@/lib/time";
import { samePath, shortName } from "./spaces";

/**
 * A project's hours (owner 2026-12-31). The one kind of time Pluto can tie to a project is a focus
 * session on one of its tasks. App and site time has no project in it (window titles are never
 * stored), and commits, pushes and assistant chats are moments, not lengths of time, so they are
 * shown as counts and never turned into hours.
 */
export interface ProjectHours {
  /** The days shown, oldest first, today last. */
  days: { day: string; seconds: number }[];
  weekSeconds: number;
  weekSessions: number;
  /** In the days shown. */
  totalSeconds: number;
  /** Tasks with time in the days shown, longest first. */
  tasks: { key: string; title: string; seconds: number; sessions: number }[];
  pieces: FocusPiece[];
}

/** The Monday of the week `d` is in (Pluto's weeks start on Monday, as in the assistants' usage). */
export const mondayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

/** What to ask the core for: this week and the last `days` days. */
export function hoursRange(days: number, now = new Date()): { from: number; to: number } {
  return {
    from: Math.min(mondayOf(now).getTime(), daysAgo(days - 1, now).getTime()),
    to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime(),
  };
}

const seconds = (ps: FocusPiece[]) => Math.round(ps.reduce((n, p) => n + p.ms, 0) / 1000);
const sessions = (ps: FocusPiece[]) => new Set(ps.map((p) => p.id)).size;

export function projectHours(spans: FocusSpan[], project: string, days: number, now = new Date()): ProjectHours {
  const mine = focusPieces(spans.filter((s) => s.project === project));
  const first = ymd(daysAgo(days - 1, now));
  const today = ymd(now);
  const monday = ymd(mondayOf(now));
  const shown = mine.filter((p) => p.day >= first && p.day <= today);
  const week = mine.filter((p) => p.day >= monday && p.day <= today);
  const by = msByDay(shown);
  const tasks = new Map<string, FocusPiece[]>();
  for (const p of shown) {
    const key = p.taskId ?? p.title;
    tasks.set(key, [...(tasks.get(key) ?? []), p]);
  }
  return {
    days: Array.from({ length: days }, (_, i) => ymd(daysAgo(days - 1 - i, now))).map((day) => ({ day, seconds: Math.round((by.get(day) ?? 0) / 1000) })),
    weekSeconds: seconds(week),
    weekSessions: sessions(week),
    totalSeconds: seconds(shown),
    tasks: [...tasks.entries()]
      .map(([key, ps]) => ({ key, title: ps[ps.length - 1]?.title || "Untitled task", seconds: seconds(ps), sessions: sessions(ps) }))
      .sort((a, b) => b.seconds - a.seconds || a.title.localeCompare(b.title)),
    pieces: [...shown].sort((a, b) => b.start - a.start),
  };
}

const times = (n: number) => `${n} focus ${n === 1 ? "session" : "sessions"}`;

/** The one sentence the tab opens with. */
export function hoursSentence(h: ProjectHours, project: string): string {
  const top = h.tasks[0];
  const most = top && h.tasks.length > 1 ? ` Over the last ${h.days.length} days the most time went to “${top.title}” (${formatDuration(top.seconds)}).` : "";
  if (h.weekSeconds === 0) return `Nothing on ${project} yet this week, ${formatDuration(h.totalSeconds)} in the last ${h.days.length} days.${most}`;
  return `${formatDuration(h.weekSeconds)} on ${project} this week, in ${times(h.weekSessions)}.${most}`;
}

const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** One row per session and day, oldest first; minutes with one decimal so the column adds up. */
export function hoursCsv(h: ProjectHours, project: string): string {
  return toCsv(
    ["Project", "Date", "Start", "End", "Minutes", "Task"],
    [...h.pieces].reverse().map((p) => [project, p.day, hm(p.start), hm(p.end), Math.round(p.ms / 6000) / 10, p.title]),
  );
}

/** What else Pluto knows about the project in the days shown: counts, never hours. */
export function alsoSeen(
  folder: string | null,
  since: number,
  events: { repo: string; kind: string; atMs: number }[],
  chats: { folder: string; kind: string; atMs: number }[],
): { commits: number; pushes: number; chats: number } {
  if (!folder) return { commits: 0, pushes: 0, chats: 0 };
  const name = shortName(folder).toLowerCase();
  const git = events.filter((e) => e.atMs >= since && samePath(e.repo, folder));
  return {
    commits: git.filter((e) => e.kind === "git_commit").length,
    pushes: git.filter((e) => e.kind === "git_push").length,
    chats: chats.filter((c) => c.atMs >= since && c.kind === "done" && c.folder.toLowerCase() === name).length,
  };
}
