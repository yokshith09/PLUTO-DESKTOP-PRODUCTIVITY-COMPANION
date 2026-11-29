import { useEffect, useRef } from "react";
import { ipc } from "@/ipc";
import { notify } from "@/lib/notify";
import { dueSoon, useCalendarEvents } from "./useCalendar";

/** "Stand-up in 5 min" above the pet, with Join when the event has a meeting link (P5 item 3). */
export function useEventReminders() {
  const { events } = useCalendarEvents(2);
  const announced = useRef(new Set<string>());
  useEffect(() => {
    const check = () => {
      for (const e of dueSoon(events, Date.now(), announced.current)) {
        announced.current.add(e.id);
        const mins = Math.max(1, Math.round((e.start - Date.now()) / 60_000));
        const url = e.join_url;
        notify.info(`${e.title} in ${mins} min`, {
          ...(e.location && !url ? { description: e.location } : {}),
          ...(url ? { action: { label: "Join", onClick: () => void ipc.openUrl(url) } } : {}),
        });
      }
    };
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [events]);
}
