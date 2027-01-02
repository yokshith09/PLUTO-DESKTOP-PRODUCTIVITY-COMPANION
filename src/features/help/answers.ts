import type { Page } from "@/features/shell/Sidebar";

/**
 * What goes wrong most often, answered inside the app, so help also works without a connection
 * (owner 2027-01-02: "help page in app"). The website's help page says the same for people who
 * can't open Pluto (`scripts/site-pages/help.html`). Names in quotes here are the app's own.
 */
export interface Answer { id: string; q: string; a: string; go?: { page: Page; label: string }; profile?: boolean }

export const ANSWERS: { title: string; items: Answer[] }[] = [
  {
    title: "The pet",
    items: [
      { id: "pet-gone", q: "The pet has disappeared", a: "It hides while a game, film or presentation fills the screen, and comes back afterwards. If it doesn't, right-click the Pluto icon near the clock and choose “Bring the pet back”." },
      { id: "pet-stuck", q: "I can't move the pet, or nothing happens when I click it", a: "Right-click the Pluto icon near the clock, quit Pluto and start it again. Versions before 0.7.4 could freeze like this, so check that you have a newer one. If it still happens, write to us.", go: { page: "settings", label: "See your version" } },
      { id: "pet-way", q: "The pet is in my way", a: "Make it smaller or see-through, or switch off “Show on desktop”. Everything else keeps working without it.", go: { page: "character", label: "Open Character" } },
    ],
  },
  {
    title: "Your data",
    items: [
      { id: "time-off", q: "My time isn't being counted", a: "Time tracking is off until you switch it on. On the Time page, open “Tracking and privacy” and switch on “Track app usage”. Websites have their own switch below it.", go: { page: "time", label: "Open Time" } },
      { id: "diary-password", q: "I forgot my diary password", a: "On the locked diary, choose “Forgot the password? Use the recovery key”. Without that key nobody can open the diary, and that includes us: we don't have a copy of your password, your key or your diary.", go: { page: "diary", label: "Open Diary" } },
      { id: "encrypted", q: "Pluto says it can't open my data", a: "Pluto's database is encrypted on Windows, and Windows keeps the key for your account. If Windows was installed again, that key is gone. Put the file you saved with “Save recovery key…” in the folder the message names, and open Pluto again. Without that file nobody can open the data, and that includes us.", go: { page: "settings", label: "Save your recovery key" } },
      { id: "move", q: "How do I move Pluto to a new computer?", a: "On the old computer choose “Export everything” under Settings, Data. On the new one choose “Import from a file” before you add anything there, because import needs an empty Pluto.", go: { page: "settings", label: "Open Settings" } },
      { id: "deleted", q: "I deleted something by mistake", a: "Deleted tasks, notes and meetings wait in the Bin. Restore them from there.", go: { page: "bin", label: "Open Bin" } },
      { id: "newer", q: "How do I get a newer version?", a: "Settings, Updates says which version you have and whether there is a newer one. Your tasks, notes and time stay when you update.", go: { page: "settings", label: "Open Settings" } },
    ],
  },
  {
    title: "Your account",
    items: [
      { id: "need-account", q: "Do I need an account?", a: "No. Everything on this computer works without one, and always will. An account is for what you do together with other people, which comes later.", go: { page: "settings", label: "Open Profile" }, profile: true },
      { id: "no-code", q: "The sign-in code didn't arrive", a: "Wait a minute and look in your spam folder. Then check the address you typed and ask for a new code; only the newest request works. We will never ask you for the code.", go: { page: "settings", label: "Open Profile" }, profile: true },
      { id: "no-password", q: "I forgot my Pluto password", a: "There isn't one. You sign in with a code we email you each time, so there is nothing to forget and nothing that can leak. Your diary and your vault have passwords of their own, and those never leave this computer." },
    ],
  },
  {
    title: "Assistants",
    items: [
      { id: "assistant", q: "My coding assistant can't find Pluto", a: "Check that Assistants is switched on and that your assistant is connected. Then close the assistant completely and open it again; it looks for Pluto only when it starts.", go: { page: "mcp", label: "Open Assistants" } },
    ],
  },
];

/** Every word typed is somewhere in the text, in any order. */
export const matches = (words: string, ...text: string[]) => {
  const all = text.join(" ").toLowerCase();
  return words.toLowerCase().split(/\s+/).every((w) => all.includes(w));
};
