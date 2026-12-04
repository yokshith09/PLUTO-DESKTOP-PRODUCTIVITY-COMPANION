/** Call mode: the pet fades to at most 35% while a call is on, and never gets brighter for it. */
export const CALL_OPACITY = 0.35;
export function callOpacity(base: number, inCall: boolean): number {
  return inCall ? Math.min(base, CALL_OPACITY) : base;
}

/** The preference the shell reads (`ui.call_mode`); on unless switched off. */
export const CALL_MODE_PREF = "ui.call_mode";
export function parseCallMode(raw: unknown): boolean {
  return typeof raw === "boolean" ? raw : true;
}

/** Game mode (`ui.game_mode`): reminders wait while a game or film fills the screen; on unless off. */
export const GAME_MODE_PREF = "ui.game_mode";
