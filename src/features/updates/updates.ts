import type { UpdateStatus } from "@/ipc";

/** The version the pet (or Settings) already told this person about. */
export const TOLD_PREF = "ui.update_told";

/** There is something for the person to do: download, or restart. */
export const wantsYou = (s: UpdateStatus | undefined): s is UpdateStatus & { version: string } =>
  !!s?.version && (s.phase === "available" || s.phase === "ready");

/** The pet's line for a version it hasn't mentioned yet. Clicking the bubble opens Settings. */
export function updateLine(s: UpdateStatus): string | null {
  if (!wantsYou(s)) return null;
  return s.phase === "ready"
    ? `Pluto ${s.version} is ready. Click to restart now, or leave it for later`
    : `Pluto ${s.version} is out. Click to see it`;
}

/** "today at 14:03", "yesterday at 09:10", "on 3 March". */
export function lastChecked(at: number, now = new Date()): string {
  const d = new Date(at);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (days <= 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `on ${d.toLocaleDateString([], { day: "numeric", month: "long" })}`;
}
