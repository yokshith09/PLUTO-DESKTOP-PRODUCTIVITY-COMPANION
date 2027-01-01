// Browser/test stand-in for invites: a made-up server with one friend's code that works.
import type { Invites, InviteStatus, PetPack } from "./types";

type Fail = (code: "VALIDATION", message: string) => never;

const NINE: [id: string, name: string, description: string][] = [
  ["linklings", "Linklings", "Linklings, two round friends joined by a glowing ring"],
  ["patch", "Patch", "Patch, a raccoon who mends things"],
  ["glitchbit", "Glitchbit", "Glitchbit, a cat made of dark cubes"],
  ["scrib", "Scrib", "Scrib, a folded-paper creature that draws"],
  ["zip", "Zip", "Zip, a small robot that delivers parcels"],
  ["puddle", "Puddle", "Puddle, a cloud in rain boots"],
  ["mushi", "Mushi", "Mushi, a calm mushroom who likes walks"],
  ["jelli", "Jelli", "Jelli, a jellyfish lit from inside"],
  ["astro", "Astro", "Astro, a golden starfish with too much energy"],
];

export function makeInvites(fail: Fail) {
  const packs: PetPack[] = NINE.map(([id, display_name, description]) => ({ id, display_name, description, rows: 9, format: "webp", source: "builtin", reactions: {} }));
  const mine: InviteStatus = { code: "PLUT2345", friends: { waiting: 1, active: 3 }, friends_per_reward: 2, invited: "no", credits: 1, unlocked: [] };
  const page = (asked: boolean): Invites => ({
    phase: asked ? "open" : "not_asked",
    status: asked ? structuredClone(mine) : null,
    characters: packs.map((pack) => ({ pack, unlocked: mine.unlocked.includes(pack.id) })),
  });
  return {
    has: (id: string) => packs.some((p) => p.id === id),
    unlocked: () => packs.filter((p) => mine.unlocked.includes(p.id)),
    commands: {
      invites_look: () => page(false),
      invites_status: () => page(true),
      invites_redeem: (a: Record<string, unknown>) => {
        const code = String(a.code).toUpperCase().replace(/[\s-]/g, "");
        if (code !== "ABCD2345") fail("VALIDATION", "That code doesn't exist. Check it with your friend.");
        mine.invited = "waiting";
        return page(true);
      },
      invites_claim: (a: Record<string, unknown>) => {
        const item = String(a.item);
        if (!mine.unlocked.includes(item)) {
          if (mine.credits < 1) fail("VALIDATION", "You have no character to choose yet.");
          mine.credits -= 1;
          mine.unlocked.push(item);
        }
        return page(true);
      },
    },
  };
}
