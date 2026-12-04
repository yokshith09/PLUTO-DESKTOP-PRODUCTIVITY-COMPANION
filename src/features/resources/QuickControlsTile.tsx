import { Tile } from "@/features/shell/PageHeader";
import { QuickControls } from "./QuickControls";
import { SystemSwitches } from "./SystemSwitches";

/** Quick controls as their own Today tile (owner 2026-12-04: separate from System). */
export function QuickControlsTile({ className }: { className?: string }) {
  return (
    <Tile className={className} title="Quick controls">
      <QuickControls />
      <SystemSwitches />
    </Tile>
  );
}
