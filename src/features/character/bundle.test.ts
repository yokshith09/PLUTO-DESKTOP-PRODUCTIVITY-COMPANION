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
/** Collection 1 is what invites unlock (owner 2026-12-29): finished, but not in the installer until the invites page is. */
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
        expect(shipped.includes(`../packs/${id}/${f}`), f).toBe(COLLECTION_2.includes(id));
      }
      const brief = JSON.parse(readFileSync(resolve(root, "desktop-pet-docs/design", INVITES.includes(id) ? "collection-1" : "collection-2", `${id}.json`), "utf8")) as { name: string; reactions: unknown; special: Record<string, unknown> };
      const extras = JSON.parse(readFileSync(resolve(root, "packs", id, "pluto.json"), "utf8")) as { reactions: unknown; special: Record<string, unknown> };
      expect(extras.reactions).toEqual(brief.reactions);
      expect(brief.special).toMatchObject(extras.special);
    });
  }
  it("offers the characters invites unlock on the server, and no others", () => {
    const server = readFileSync(resolve(root, "server/src/referral.ts"), "utf8").match(/UNLOCKABLE = \[([^\]]+)\]/)?.[1] ?? "";
    expect([...server.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(INVITES);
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
