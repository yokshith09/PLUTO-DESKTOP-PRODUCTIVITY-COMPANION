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
const COLLECTION_2 = ["echo", "ember", "gilly", "lumi", "mallow", "moony", "nib", "prickles", "sunny", "waddles", "wobble"];
/**
 * What invites unlock, one friend each, first to last: the owner's own numbers from when the
 * characters were approved, the rule from 2027-01-01. Shipped in a folder of its own, so the
 * library shows only unlocked ones.
 */
const LADDER = ["linklings", "patch", "glitchbit", "scrib", "zip", "puddle", "mushi", "jelli", "astro", "gilly", "lumi", "waddles", "prickles", "ember", "sunny", "moony", "echo", "mallow", "nib", "wobble"];
describe("built-in characters in the installer", () => {
  it("only ships packs that exist", () => {
    const packs = readdirSync(resolve(root, "packs"));
    expect(packs).toEqual(expect.arrayContaining(SHIPPED));
  });
  for (const id of LADDER) {
    it(`has ${id} complete, with frames for its special`, () => {
      for (const f of ["pet.json", "pluto.json", "spritesheet.webp", "special.webp"]) {
        expect(existsSync(resolve(root, "packs", id, f)), f).toBe(true);
        expect(conf.bundle.resources[`../packs/${id}/${f}`], f).toBe(`packs-invites/${id}/${f}`);
      }
      const brief = JSON.parse(readFileSync(resolve(root, "desktop-pet-docs/design", COLLECTION_2.includes(id) ? "collection-2" : "collection-1", `${id}.json`), "utf8")) as { name: string; reactions: unknown; special: Record<string, unknown> };
      const extras = JSON.parse(readFileSync(resolve(root, "packs", id, "pluto.json"), "utf8")) as { reactions: unknown; special: Record<string, unknown> };
      expect(extras.reactions).toEqual(brief.reactions);
      expect(brief.special).toMatchObject(extras.special);
    });
  }
  it("unlocks the same twenty in the same order on the server, in the app, in its preview and on the website", () => {
    const lists = [
      ["server/src/referral.ts", /LADDER = \[([^\]]+)\]/, /"([^"]+)"/g],
      ["crates/pluto-core/src/invites.rs", /LADDER: \[&str; 20\] = \[([^\]]+)\]/, /"([^"]+)"/g],
      ["src/ipc/mockInvites.ts", /LADDER: PetPack\[\] = \[([\s\S]+?)\n\];/, /made\("([^"]+)"/g],
      ["website/characters.html", /<ul class="coming-grid">([\s\S]+?)<\/ul>/, /coming\/([a-z]+)\.webp/g],
    ] as const;
    for (const [file, list, name] of lists) {
      const names = readFileSync(resolve(root, file), "utf8").match(list)?.[1] ?? "";
      expect([...names.matchAll(name)].map((m) => m[1]), file).toEqual(LADDER);
    }
  });
  it("has words in the app for every reason the server can say no with, and the same number of days", () => {
    const server = readFileSync(resolve(root, "server/src/referral.ts"), "utf8");
    const app = readFileSync(resolve(root, "crates/pluto-core/src/invites.rs"), "utf8");
    const reasons = [...server.matchAll(/\bno\("([a-z-]+)"/g)].map((m) => m[1]);
    expect(reasons.length).toBeGreaterThanOrEqual(7);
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
