import { useEffect, useState } from "react";
import { PageHeader, Panel } from "@/features/shell/PageHeader";
import { ipc } from "@/ipc";
import { NEWS, SEEN_PREF, compareVersions, newsSince, shortVersion } from "./whatsNew";

/** What's new (FR-35): what changed in each version, newest first. */
export function WhatsNewPage({ current = __APP_VERSION__ }: { current?: string }) {
  // Which entries were new when the page opened; opening it counts as having seen them.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    void ipc.prefsGet<string>(SEEN_PREF).then((seen) => {
      if (seen && seen !== current) setFresh(new Set(newsSince(seen, current).map((n) => n.version)));
      if (seen !== current) void ipc.prefsSet(SEEN_PREF, current);
    }, () => undefined);
  }, [current]);
  const shown = NEWS.filter((n) => compareVersions(n.version, current) <= 0);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="What's new" description={`You have Pluto ${current}.`} />
      <div className="space-y-4">
        {shown.map((n) => (
          <Panel key={n.version} className="px-5 py-4">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[13px] font-semibold">Pluto {shortVersion(n.version)}</h2>
              {fresh.has(n.version) && <span className="rounded-md bg-primary/12 px-1.5 text-[11px] font-medium leading-5 text-primary">New</span>}
            </div>
            <p className="mt-1 text-[15px] font-medium">{n.title}</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] text-muted-foreground marker:text-muted-foreground/60">
              {n.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}
