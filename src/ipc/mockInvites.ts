// Browser/test stand-in for invites: a made-up server with one friend's code that works.
import type { Invites, InviteStatus, PetPack } from "./types";

type Fail = (code: "VALIDATION", message: string) => never;

/** A character that brings its own frames for its special (`special.webp`). */
const made = (id: string, name: string, kind: string, special: NonNullable<PetPack["special"]>): PetPack =>
  ({ id, display_name: name, description: `${name}, ${kind}`, rows: 9, format: "webp", source: "builtin", reactions: {}, special: { ...special, strip: true } });

/** The twenty, in the order they unlock. */
const LADDER: PetPack[] = [
  made("linklings", "Linklings", "two round friends joined by a glowing ring", { name: "Link Pulse", line: "We felt that. Both of us.", pose: "cheer", trigger: "tasks", every: 5 }),
  made("patch", "Patch", "a raccoon who mends things", { name: "Quick Fix", line: "There. Good as new.", pose: "work", trigger: "tasks", every: 5 }),
  made("glitchbit", "Glitchbit", "a cat made of dark cubes", { name: "Pixel Shift", line: "Bzt. Was I over there?", pose: "jump", trigger: "click", every: 5 }),
  made("scrib", "Scrib", "a folded-paper creature that draws", { name: "Fold & Fly", line: "Wait for it... whoosh.", pose: "jump", trigger: "tasks", every: 5 }),
  made("zip", "Zip", "a small robot that delivers parcels", { name: "Delivery Dash", line: "Special delivery. No signature needed.", pose: "turn", trigger: "daily", every: 3 }),
  made("puddle", "Puddle", "a cloud in rain boots", { name: "Rain Dance", line: "Puddles are just happy floors.", pose: "party", trigger: "click", every: 5 }),
  made("mushi", "Mushi", "a calm mushroom who likes walks", { name: "Mushroom Bloom", line: "Give it time. Things grow.", pose: "cheer", trigger: "daily", every: 3 }),
  made("jelli", "Jelli", "a jellyfish lit from inside", { name: "Aurora Flow", line: "Breathe in... and glow.", pose: "cheer", trigger: "daily", every: 3 }),
  made("astro", "Astro", "a golden starfish with too much energy", { name: "Starburst", line: "Three, two, one... STAR!", pose: "party", trigger: "tasks", every: 5 }),
  made("gilly", "Gilly", "a tiny pastel axolotl", { name: "Bubble Bloom", line: "Blub! Make a wish, quick.", pose: "cheer", trigger: "click", every: 6 }),
  made("lumi", "Lumi", "a small golden firefly", { name: "Light Trail", line: "Follow the light!", pose: "party", trigger: "tasks", every: 5 }),
  made("waddles", "Waddles", "a round baby penguin", { name: "Penguin Slide", line: "Meant to do that.", pose: "party", trigger: "tasks", every: 4 }),
  made("prickles", "Prickles", "a small round cactus", { name: "Desert Bloom", line: "Don't tell anyone I'm fun.", pose: "cheer", trigger: "daily", every: 3 }),
  made("ember", "Ember", "a small pastel dragon", { name: "Spark Breath", line: "Stand back. Tiny dragon.", pose: "cheer", trigger: "tasks", every: 5 }),
  made("sunny", "Sunny", "a little sunflower", { name: "Sunshine Bloom", line: "There you are, sun!", pose: "party", trigger: "daily", every: 2 }),
  made("moony", "Moony", "a sleepy crescent moon", { name: "Full Moon", line: "Mmm... just a moment longer.", pose: "cheer", trigger: "daily", every: 3 }),
  made("echo", "Echo", "a retro cassette tape", { name: "Rewind", line: "Hold on, best part again!", pose: "party", trigger: "click", every: 5 }),
  made("mallow", "Mallow", "a soft marshmallow", { name: "Toast Mode", line: "Golden. Just like that.", pose: "cheer", trigger: "daily", every: 4 }),
  made("nib", "Nib", "a small walking pencil", { name: "Doodle Dash", line: "Hang on, I have an idea.", pose: "work", trigger: "tasks", every: 6 }),
  made("wobble", "Wobble", "a lopsided, squishy oddball", { name: "Wobble Flip", line: "Which way is up again?", pose: "party", trigger: "click", every: 4 }),
];

export function makeInvites(fail: Fail) {
  const mine: InviteStatus = { code: "PLUT2345", friends: { waiting: 1, active: 2 }, invited: "no", unlocked: LADDER.slice(0, 2).map((p) => p.id) };
  // As in the app: what the server says is remembered only once it has been asked.
  let seen: string[] = [];
  const page = (asked: boolean): Invites => {
    if (asked) seen = mine.unlocked;
    return {
      phase: asked ? "open" : "not_asked",
      status: asked ? structuredClone(mine) : null,
      characters: LADDER.map((pack) => ({ pack, unlocked: seen.includes(pack.id) })),
    };
  };
  return {
    has: (id: string) => LADDER.some((p) => p.id === id),
    unlocked: () => LADDER.filter((p) => seen.includes(p.id)),
    commands: {
      invites_look: () => page(false),
      invites_status: () => page(true),
      invites_redeem: (a: Record<string, unknown>) => {
        const code = String(a.code).toUpperCase().replace(/[\s-]/g, "");
        if (code !== "ABCD2345") fail("VALIDATION", "That code doesn't exist. Check it with your friend.");
        mine.invited = "waiting";
        return page(true);
      },
    },
  };
}
