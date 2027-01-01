// Generated types for settings (F0-07)
// TODO: auto-generate from Rust types with ts-rs

export type ThemeOption = "light" | "dark" | "system";
export type ColourOption = "periwinkle" | "indigo" | "ultraviolet" | "amethyst" | "copper";
export type FontSize = "S" | "M" | "L";
export type PetSize = "S" | "M" | "L";

export interface Settings {
  "general.autostart": boolean;
  "general.theme": ThemeOption;
  "general.font_size": FontSize;
  /** The accent colour of the app (U-10). */
  "general.colour": ColourOption;
  "pet.visible": boolean;
  "pet.size": PetSize;
  "pet.opacity": number;
  "pet.always_on_top": boolean;
  "pet.typing": boolean;
  "pet.hover_card": boolean;
  /** Hide while another app fills the screen (a game, a film, a presentation). */
  "pet.hide_fullscreen": boolean;
  /** Play/pause/next buttons under the pet (off until turned on). */
  "pet.media": boolean;
  /** The pet follows the mouse pointer, small and beside it (off by default). */
  "pet.follow_pointer": boolean;
  /** Thrown, the pet slides on and bounces off the screen's edges (on by default). */
  "pet.throw": boolean;
  /** Now and then the pet strolls a little to either side of its spot (off by default). */
  "pet.wander": boolean;
  /** Installed pet pack shown instead of the bear (FR-63); null = the bear. */
  "pet.pack": string | null;
  /** AI assistants on this PC may connect (MCP); off by default. */
  "mcp.enabled": boolean;
  "mcp.focus_guard": boolean;
  "shortcuts.global_open": string | null;
  "shortcuts.global_new_note": string | null;
  "shortcuts.global_pet": string | null;
  "shortcuts.global_quick": string | null;
  "shortcuts.global_mic": string | null;
  "shortcuts.global_new_task": string | null;
  "tracking.apps": boolean;
  "tracking.exclude_apps": string[];
  "tracking.sites": boolean;
  /** macOS: also read Safari (can't tell private windows apart). */
  "tracking.safari": boolean;
  /** Ask GitHub once a day for a newer Pluto (does nothing in a build without an update key). */
  "updates.check": boolean;
  /** Download a newer version without asking first. Never restarts by itself. */
  "updates.auto_download": boolean;
  "advanced.log_level": "trace" | "debug" | "info" | "warn" | "error";
}

export type SettingsKey = keyof Settings;
