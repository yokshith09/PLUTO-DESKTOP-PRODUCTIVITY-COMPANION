import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const conf = JSON.parse(readFileSync(resolve(root, "src-tauri/tauri.conf.json"), "utf8")) as { bundle: { resources: Record<string, string> } };
const shipped = Object.keys(conf.bundle.resources);

/**
 * 2026-11-19: the installer shipped the four built-in characters without their `pluto.json`, so no
 * character's own reactions or special worked in the installed app. Each shipped pack now ships whole.
 * (Mira and Raja were deleted from the app, owner 2026-11-20.)
 */
const SHIPPED = ["bolt", "ghosty", "mochi", "pip"];
/** Collection 2 ships for everyone, each with its own frames for its special (2026-12-31). */
const COLLECTION_2 = ["axie", "echo", "ember", "lumi", "mallow", "moony", "nib", "prickles", "sunny", "waddles", "wobble"];
/** Collection 1 is what invites unlock (owner 2026-12-29): shipped in a folder of its own, so the library shows only unlocked ones. */
const INVITES = ["astro", "glitchbit", "jelli", "linklings", "mushi", "patch", "puddle", "scrib", "zip"];
describe("built-in characters in the installer", () => {
  it("only ships packs that exist", () => {
    const packs = readdirSync(resolve(root, "packs"));
    expect(packs).toEqual(expect.arrayContaining(SHIPPED));
  });
  for (const id of [...COLLECTION_2, ...INVITES]) {
    it(`has ${id} complete, with frames for its special`, () => {
      for (const f of ["pet.json", "pluto.json", "spritesheet.webp", "special.webp"]) {
        expect(existsSync(resolve(root, "packs", id, f)), f).toBe(true);
        expect(conf.bundle.resources[`../packs/${id}/${f}`], f).toBe(`${INVITES.includes(id) ? "packs-invites" : "packs"}/${id}/${f}`);
      }
      const brief = JSON.parse(readFileSync(resolve(root, "desktop-pet-docs/design", INVITES.includes(id) ? "collection-1" : "collection-2", `${id}.json`), "utf8")) as { name: string; reactions: unknown; special: Record<string, unknown> };
      const extras = JSON.parse(readFileSync(resolve(root, "packs", id, "pluto.json"), "utf8")) as { reactions: unknown; special: Record<string, unknown> };
      expect(extras.reactions).toEqual(brief.reactions);
      expect(brief.special).toMatchObject(extras.special);
    });
  }
  it("offers the characters invites unlock on the server and in the app, and no others", () => {
    for (const [file, list] of [["server/src/referral.ts", /UNLOCKABLE = \[([^\]]+)\]/], ["crates/pluto-core/src/invites.rs", /UNLOCKABLE: \[&str; 9\] = \[([^\]]+)\]/]] as const) {
      const names = readFileSync(resolve(root, file), "utf8").match(list)?.[1] ?? "";
      expect([...names.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort(), file).toEqual(INVITES);
    }
  });
  it("has words in the app for every reason the server can say no with, and the same number of days", () => {
    const server = readFileSync(resolve(root, "server/src/referral.ts"), "utf8");
    const app = readFileSync(resolve(root, "crates/pluto-core/src/invites.rs"), "utf8");
    const reasons = [...server.matchAll(/\bno\("([a-z-]+)"/g)].map((m) => m[1]);
    expect(reasons.length).toBeGreaterThanOrEqual(8);
    for (const r of reasons) expect(app, r).toContain(`Some("${r}")`);
    expect(server).toContain("NEW_FOR_DAYS = 14");
    expect(server).toContain("ACTIVE_DAYS = 3");
    expect(readFileSync(resolve(root, "src/features/character/InvitesPanel.tsx"), "utf8")).toMatch(/first 14 days[\s\S]*3 different days/);
  });
  for (const id of SHIPPED) {
    it(`ships ${id} with its pet.json, pluto.json and sprite sheet`, () => {
      for (const f of ["pet.json", "pluto.json", "spritesheet.webp"]) {
        expect(existsSync(resolve(root, "packs", id, f))).toBe(true);
        expect(shipped).toContain(`../packs/${id}/${f}`);
      }
    });
  }
});
