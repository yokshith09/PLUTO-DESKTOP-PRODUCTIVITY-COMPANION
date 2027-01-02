import { useCallback, useEffect, useRef, useState } from "react";
import type { Note, NotePatch } from "@/ipc";

export type DraftStatus = "saved" | "saving" | "failed";
interface Draft { title: string; body: string }

/** How long after the last key the note is saved. */
const PAUSE_MS = 500;
/** How long until a save that failed is tried again. */
const RETRY_MS = 4000;

/**
 * The title and text of an open note, and when they are saved. The rules (owner 2027-01-02, "the
 * work is not saving properly"):
 *  - what you typed is saved half a second after you stop, and at once when the note closes, the
 *    window loses focus or the pointer leaves it (on its way to the X);
 *  - a save that fails keeps your text, says so, and is tried again;
 *  - a change made in another window shows here only while nothing of yours is waiting to be
 *    saved, and only if it is newer than your own last save.
 */
export function useNoteDraft(note: Note, save: (patch: NotePatch) => Promise<Note>) {
  const [draft, setDraft] = useState<Draft>({ title: note.title, body: note.body });
  const [status, setStatus] = useState<DraftStatus>("saved");
  const latest = useRef(draft);
  const dirty = useRef(false);
  const savedAt = useRef(note.edited_at);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Saves what is waiting, one save at a time; false when it could not be saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (running.current) await running.current;
    if (!dirty.current) return true;
    dirty.current = false;
    const mine = saveRef.current(latest.current).then(
      (saved) => { savedAt.current = Math.max(savedAt.current, saved.edited_at); return true; },
      () => { dirty.current = true; return false; },
    );
    running.current = mine;
    const ok = await mine;
    running.current = null;
    setStatus(!ok ? "failed" : dirty.current ? "saving" : "saved");
    if (!ok) timer.current = setTimeout(() => void flush(), RETRY_MS);
    return ok;
  }, []);

  const edit = useCallback((next: Partial<Draft>) => {
    latest.current = { ...latest.current, ...next };
    setDraft(latest.current);
    dirty.current = true;
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), PAUSE_MS);
  }, [flush]);

  useEffect(() => {
    const now = () => void flush();
    window.addEventListener("blur", now);
    window.addEventListener("pagehide", now);
    document.documentElement.addEventListener("mouseleave", now);
    return () => {
      window.removeEventListener("blur", now);
      window.removeEventListener("pagehide", now);
      document.documentElement.removeEventListener("mouseleave", now);
      // The page is going away with something unsaved (another page, a closed window): save it.
      now();
    };
  }, [flush]);

  useEffect(() => {
    if (dirty.current || running.current || note.edited_at <= savedAt.current) return;
    savedAt.current = note.edited_at;
    latest.current = { title: note.title, body: note.body };
    setDraft(latest.current);
  }, [note.title, note.body, note.edited_at]);

  return { title: draft.title, body: draft.body, status, edit, flush };
}
