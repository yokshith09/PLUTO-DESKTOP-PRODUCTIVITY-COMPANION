import { Tile } from "@/features/shell/PageHeader";
import { LaunchSetsPanel } from "./LaunchSetsPanel";

/** Launch Buddy on Today (owner 2026-12-03: "keep it in today overview", not in Settings). */
export function LaunchCard({ className }: { className?: string }) {
  return (
    <Tile className={className} title="Launch Buddy" bodyClassName="overflow-y-auto px-4">
      <LaunchSetsPanel />
    </Tile>
  );
}
