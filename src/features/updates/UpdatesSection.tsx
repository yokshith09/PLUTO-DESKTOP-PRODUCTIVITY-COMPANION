import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Row, Section } from "@/features/settings/parts";
import { useSetting } from "@/hooks/useTheme";
import { errorMessage, ipc, type UpdateStatus } from "@/ipc";
import { notify } from "@/lib/notify";
import { TOLD_PREF, lastChecked, wantsYou } from "./updates";
import { useUpdate } from "./useUpdate";

/** Settings: which Pluto you have, whether there is a newer one, and how it looks for it (FR-36). */
export function UpdatesSection({ onWhatsNew }: { onWhatsNew?: (() => void) | undefined }) {
  const { status, later, putOff } = useUpdate();
  const [look, setLook] = useSetting("updates.check");
  const [auto, setAuto] = useSetting("updates.auto_download");
  const here = useRef<HTMLDivElement>(null);
  const waiting = wantsYou(status);

  // Opened from the pet's message or the sidebar: show this part of the page.
  const opened = useRef(false);
  useEffect(() => {
    if (!status || opened.current) return;
    opened.current = true;
    if (waiting) here.current?.scrollIntoView?.({ block: "center" });
  }, [status, waiting]);
  // Seen here, so the pet needn't say it as well.
  useEffect(() => {
    if (waiting) void ipc.prefsSet(TOLD_PREF, status.version);
  }, [waiting, status?.version]);

  if (!status) return null;
  const run = (action: () => Promise<UpdateStatus>) => () => void action().catch((e: unknown) => notify.error(errorMessage(e)));
  const updates = status.phase !== "off" && status.phase !== "store";
  return (
    <div ref={here}>
      <Section title="Updates">
        <Main status={status} later={later} putOff={putOff} run={run} />
        <Row label="What's new" hint="What changed in this version and the ones before it.">
          <Button size="sm" variant="secondary" onClick={onWhatsNew}>Show</Button>
        </Row>
        {updates && (
          <>
            <Row label="Look for new versions" hint="Once a day Pluto asks GitHub for one small file that names the newest version. GitHub sees your internet address (IP), as any website does. Nothing about you or your data is in the request. Off: Pluto only asks when you press Check now.">
              <Switch checked={look ?? true} onCheckedChange={(v) => void setLook(v)} aria-label="Look for new versions" />
            </Row>
            <Row label="Download new versions by itself" hint="Off: Pluto asks you before it downloads. It never restarts by itself.">
              <Switch checked={auto ?? false} onCheckedChange={(v) => void setAuto(v)} aria-label="Download new versions by itself" />
            </Row>
          </>
        )}
      </Section>
    </div>
  );
}

function Main({ status: s, later, putOff, run }: {
  status: UpdateStatus; later: boolean; putOff: () => void; run: (action: () => Promise<UpdateStatus>) => () => void;
}) {
  const you = `You have Pluto ${s.current}.`;
  switch (s.phase) {
    case "off":
      return <Row label={`Pluto ${s.current}`} hint="This version does not update itself. New versions are on the website."><span /></Row>;
    case "store":
      return <Row label={`Pluto ${s.current}`} hint="The Microsoft Store keeps Pluto up to date."><span /></Row>;
    case "available":
      return (
        <Row label={`Pluto ${s.version} is out`} hint={s.error ?? s.notes ?? you}>
          <Button size="sm" onClick={run(ipc.updateDownload)}>{s.error ? "Try again" : "Download"}</Button>
        </Row>
      );
    case "downloading":
      return (
        <Row label={`Downloading Pluto ${s.version}`} hint="You can keep working.">
          <div role="progressbar" aria-label="Download" aria-valuemin={0} aria-valuemax={100} {...(s.percent === null ? {} : { "aria-valuenow": s.percent })} className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${s.percent ?? 0}%` }} />
          </div>
          <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{s.percent === null ? "" : `${s.percent}%`}</span>
        </Row>
      );
    case "ready":
    case "installing": {
      const busy = s.phase === "installing";
      return (
        <Row
          label={`Pluto ${s.version} is ready`}
          hint={busy ? "Pluto closes now and opens again by itself." : later ? "It waits here until you restart Pluto from this page." : "Pluto saves everything, closes, and opens again as the new version."}
        >
          {!later && !busy && <Button size="sm" variant="ghost" onClick={putOff}>Later</Button>}
          <Button size="sm" disabled={busy} onClick={run(ipc.updateInstall)}>{busy ? "Restarting" : "Restart now"}</Button>
        </Row>
      );
    }
    default: {
      const checking = s.phase === "checking";
      const label = s.checked_at && !s.error ? `Pluto ${s.current} is the newest version` : `Pluto ${s.current}`;
      const hint = s.error ?? (s.checked_at ? `Checked ${lastChecked(s.checked_at)}.` : "Pluto hasn't looked for a newer version yet.");
      return (
        <Row label={label} hint={checking ? "Asking GitHub for the newest version." : hint}>
          <Button size="sm" variant="secondary" disabled={checking} onClick={run(ipc.updateCheck)}>{checking ? "Checking" : "Check now"}</Button>
        </Row>
      );
    }
  }
}
