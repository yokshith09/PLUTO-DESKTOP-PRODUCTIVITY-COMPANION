import type { DomainUsage } from "@/ipc";

/**
 * Privacy radar report (P5 item 5, M11; owner 2026-11-30 chose DECISIONS U16 option d): one row
 * per visited site with time, visits, category and whether the site is itself a known ad or
 * tracking company. Pluto never sees what a page loads, and the report says so.
 */
export interface RadarRow { domain: string; category: string; seconds: number; visits: number; tracker: boolean }

export const NOTE =
  "Pluto reads only the site name in the address bar. It does not see what a page loads in the background, so a site marked \"not on the list\" is not proven clean.";

/** Known trackers first, then the most time spent. */
export function radarRows(sites: DomainUsage[]): RadarRow[] {
  return sites
    .map((d) => ({ domain: d.domain, category: d.category, seconds: d.total_seconds, visits: d.sessions, tracker: d.is_tracker }))
    .sort((a, b) => Number(b.tracker) - Number(a.tracker) || b.seconds - a.seconds || a.domain.localeCompare(b.domain));
}

const mins = (s: number) => Math.round(s / 60);
/** A spreadsheet cell: quoted, and never read as a formula (=, +, -, @ at the start). */
const cell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) || s !== String(v) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function radarCsv(rows: RadarRow[]): string {
  const head = ["Site", "Category", "Minutes", "Visits", "Known ad or tracking company"];
  const body = rows.map((r) => [r.domain, r.category, mins(r.seconds), r.visits, r.tracker ? "yes" : "not on the list"].map(cell).join(","));
  return [head.join(","), ...body].join("\n") + "\n";
}

export function radarText(rows: RadarRow[], period: string): string {
  const flagged = rows.filter((r) => r.tracker);
  const lines = [
    `Pluto privacy radar, ${period}`,
    `${rows.length} ${rows.length === 1 ? "site" : "sites"} visited; ${flagged.length} ${flagged.length === 1 ? "is a known ad or tracking company" : "are known ad or tracking companies"}.`,
    "",
    ...rows.map((r) => `${r.tracker ? "! " : "  "}${r.domain} (${r.category}): ${mins(r.seconds)} min, ${r.visits} ${r.visits === 1 ? "visit" : "visits"}`),
    "",
    NOTE,
  ];
  return lines.join("\n");
}
