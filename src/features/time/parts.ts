import type { AppUsage, UsagePart, UsageSummary } from "@/ipc";

/** Time by category, longest first (no category is "Other"). */
export function byCategory(parts: readonly UsagePart[]): [string, number][] {
  const by = new Map<string, number>();
  for (const p of parts) by.set(p.category || "Other", (by.get(p.category || "Other") ?? 0) + p.seconds);
  return [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export interface AppTotal { app: string; seconds: number; /** Longest first. */ categories: [string, number][] }

/** Time by app, longest first, each with the categories it is made of (more than one for a browser). */
export function byApp(parts: readonly UsagePart[]): AppTotal[] {
  const by = new Map<string, UsagePart[]>();
  for (const p of parts) by.set(p.app, [...(by.get(p.app) ?? []), p]);
  return [...by.entries()]
    .map(([app, ps]) => ({ app, seconds: ps.reduce((n, p) => n + p.seconds, 0), categories: byCategory(ps) }))
    .sort((a, b) => b.seconds - a.seconds || a.app.localeCompare(b.app));
}

/** The apps of one category with only the time that belongs to it, so a filter adds up to the category's total. */
export function appsIn(usage: Pick<UsageSummary, "apps" | "parts"> | undefined, category: string | null): AppUsage[] {
  const apps = usage?.apps ?? [];
  if (!category) return apps;
  const mine = new Map(byApp((usage?.parts ?? []).filter((p) => p.category === category)).map((a) => [a.app, a.seconds]));
  return apps
    .flatMap((a) => (mine.has(a.app) ? [{ ...a, category, total_seconds: mine.get(a.app) ?? 0 }] : []))
    .sort((a, b) => b.total_seconds - a.total_seconds);
}
