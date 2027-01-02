import { useEffect, useRef } from "react";
import { ipc } from "@/ipc";

/** How long you have to stay on a page before the ones you left are cleaned up. */
export const PAUSE_MS = 2_500;
/** Switching without a pause: clean up after this many pages anyway. */
export const MANY = 8;

/**
 * The web engine keeps what closed pages used until it feels like cleaning up, so memory climbs with
 * every switch (owner 2027-01-02). This asks for the clean-up once you have settled.
 */
export function useTidyMemory(page: string) {
  const left = useRef(0);
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    left.current += 1;
    const tidy = () => {
      left.current = 0;
      void ipc.memoryTidy().catch(() => undefined);
    };
    const timer = setTimeout(tidy, left.current >= MANY ? 300 : PAUSE_MS);
    return () => clearTimeout(timer);
  }, [page]);
}
