import { useEffect, useRef } from "react";
import { ipc } from "@/ipc";

/**
 * "Stroll around now and then" (FR-60): while nothing else is going on, the pet takes a short walk
 * near its own spot, rests, and goes again. This only decides when; the shell decides where and
 * moves the window (`pet_stroll`), and refuses when the pet is hidden, held or stepped aside.
 */
export const REST_MIN_MS = 25_000;
export const REST_MAX_MS = 75_000;
export const restFor = (roll: number) => REST_MIN_MS + (REST_MAX_MS - REST_MIN_MS) * Math.min(1, Math.max(0, roll));

/** `calm`: the setting is on and nothing else has the pet's attention. Anything else starts the rest over. */
export function useWander(calm: boolean, random: () => number = Math.random) {
  const roll = useRef(random);
  roll.current = random;
  useEffect(() => {
    if (!calm) return;
    let timer = 0;
    let live = true;
    const rest = () => {
      timer = window.setTimeout(() => {
        // While it walks, `calm` is false and this is set up again when it has come to rest.
        void ipc.petStroll(roll.current()).then((went) => { if (live && !went) rest(); }, () => { if (live) rest(); });
      }, restFor(roll.current()));
    };
    rest();
    return () => { live = false; clearTimeout(timer); };
  }, [calm]);
}

/** Less motion asked for in the system's settings: no throwing, no strolling. */
export const lessMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
