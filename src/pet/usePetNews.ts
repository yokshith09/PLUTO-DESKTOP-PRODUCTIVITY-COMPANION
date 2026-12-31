import { useEffect, useRef } from "react";
import { tryNudge } from "@/features/companion/useCompanion";
import { TOLD_PREF, updateLine, wantsYou } from "@/features/updates/updates";
import { SEEN_PREF, newsFor, newsLine, newsStep } from "@/features/whatsnew/whatsNew";
import { ipc, onUpdate, onWake, petSay, type UpdateStatus } from "@/ipc";

/** After the pet appeared and said hello. */
export const FIRST_MS = 15_000;
/** Quiet hours or the notification limit said no: how often to ask again while something waits. */
export const AGAIN_MS = 15 * 60_000;

/** Whether this person had Pluto before: the same rule that decides about the welcome screen. */
async function usedBefore(): Promise<boolean> {
  if ((await ipc.prefsGet<boolean>("ui.onboarded")) === true) return true;
  const [notes, tasks] = await Promise.all([ipc.notesList(false, null, "last_edited"), ipc.tasksQuery("all")]);
  return notes.length > 0 || tasks.length > 0;
}

/**
 * Two things the pet says by itself, each once per version and only within quiet hours and the
 * notification limit (FR-96): what is new after an update (FR-35), and that a newer Pluto is out
 * or ready (FR-36). It lives in the pet's window because the dashboard is closed most of the time.
 */
export function usePetNews(petShown: boolean, current: string = __APP_VERSION__) {
  const shown = useRef(petShown);
  shown.current = petShown;
  useEffect(() => {
    let over = false;
    let news: string | null = null;
    let update: UpdateStatus | null = null;
    let timer: number | undefined;

    const start = async () => {
      const seen = await ipc.prefsGet<string>(SEEN_PREF);
      const step = newsStep(seen, current, seen === null && (await usedBefore()));
      const entry = newsFor(current);
      if (step === "tell" && entry) news = newsLine(entry);
      else if (step !== "nothing") await ipc.prefsSet(SEEN_PREF, current);
    };
    const speak = async () => {
      if (over || !shown.current) return;
      const now = new Date();
      if (news) {
        // Looked at What's new meanwhile? Then there is nothing left to say.
        if ((await ipc.prefsGet<string>(SEEN_PREF)) === current) news = null;
        else {
          const text = news;
          if (await tryNudge("whats-new", now, () => petSay({ text, pose: "cheer", ms: 12_000, go: "page:whatsnew" }))) {
            news = null;
            await ipc.prefsSet(SEEN_PREF, current);
          }
        }
      }
      const waiting = update;
      const line = waiting && updateLine(waiting);
      if (waiting && line) {
        if ((await ipc.prefsGet<string>(TOLD_PREF)) === waiting.version) update = null;
        else if (await tryNudge("update", now, () => petSay({ text: line, pose: "wave", ms: 12_000, go: "page:settings" }))) {
          update = null;
          await ipc.prefsSet(TOLD_PREF, waiting.version);
        }
      }
    };
    const soon = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void speak().catch(() => undefined).then(() => { if (!over && (news || update)) soon(AGAIN_MS); });
      }, ms);
    };
    void start().catch(() => undefined).then(() => { if (!over && news) soon(FIRST_MS); });
    const offUpdate = onUpdate((s) => {
      update = wantsYou(s) ? s : null;
      if (update) soon(FIRST_MS);
    });
    const offWake = onWake(() => { if (news || update) soon(FIRST_MS); });
    return () => { over = true; window.clearTimeout(timer); offUpdate(); offWake(); };
  }, [current]);
}
