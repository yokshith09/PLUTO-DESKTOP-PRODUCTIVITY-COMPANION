import raw from "./notes.json";

/**
 * What's new (FR-35): what changed, in plain words, shipped inside the app. One entry per version,
 * newest first, 2 to 5 lines each. **Add an entry with every version bump**: a test fails if the
 * version being built has none. The release workflow puts the same lines in the update information.
 */
export interface NewsEntry {
  version: string;
  /** One short sentence; the pet says it once after the update. */
  title: string;
  lines: string[];
}

export const NEWS: readonly NewsEntry[] = raw;

/** The version this person last saw the news of (a preference). */
export const SEEN_PREF = "ui.seen_version";

/** `0.8.0` reads as `0.8`; fixes keep their last number. */
export const shortVersion = (v: string) => v.replace(/^(\d+\.\d+)\.0$/, "$1");

/** Negative if `a` is older than `b`, 0 if the same, positive if newer. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.replace(/[-+].*$/, "").split(".").map((n) => Number(n) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export const newsFor = (version: string, news: readonly NewsEntry[] = NEWS) => news.find((n) => n.version === version);

/** The entries that arrived since `seen`, up to the version that is running. */
export function newsSince(seen: string | null, current: string, news: readonly NewsEntry[] = NEWS): NewsEntry[] {
  return news.filter((n) => compareVersions(n.version, current) <= 0 && (seen === null || compareVersions(n.version, seen) > 0));
}

/**
 * What to do when Pluto starts:
 * - `remember`: nothing to say, store this version. A first install, or an older version put back.
 * - `tell`: this is an update the person hasn't heard about.
 * - `nothing`: already told.
 */
export function newsStep(seen: string | null, current: string, usedBefore: boolean): "remember" | "tell" | "nothing" {
  // Pluto was used before this feature existed: that is an update too.
  if (seen === null) return usedBefore ? "tell" : "remember";
  const d = compareVersions(current, seen);
  if (d === 0) return "nothing";
  return d > 0 ? "tell" : "remember";
}

/** The pet's one line. */
export const newsLine = (n: NewsEntry) => `New in ${shortVersion(n.version)}: ${n.title}`;
