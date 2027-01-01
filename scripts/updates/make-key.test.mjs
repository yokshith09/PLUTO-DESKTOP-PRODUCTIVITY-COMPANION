import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { URL } from "node:url";
import { main, publicKey, repoOf, withKey } from "./make-key.mjs";

const b64 = (s) => Buffer.from(s).toString("base64");
const pub = (fill = 7) => b64(`untrusted comment: minisign public key: ABC\n${Buffer.concat([Buffer.from("Ed"), Buffer.alloc(8, 1), Buffer.alloc(32, fill)]).toString("base64")}\n`);
const PRIVATE = b64("untrusted comment: rsign encrypted secret key\nRWRTY0IyVERY-SECRET\n");
const conf = (key = "") => `{\n  "version": "0.7.4",\n  "plugins": { "updater": { "pubkey": "${key}", "endpoints": [] } }\n}\n`;

/** A made-up home folder and settings file; `gh` and the key maker are stand-ins. */
function setup({ key = "", gh = false, makes = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), "pluto-key-"));
  const confPath = join(home, "tauri.conf.json");
  writeFileSync(confPath, conf(key));
  const said = [];
  const ran = [];
  const run = (cmd, args) => {
    ran.push([cmd, ...args].join(" "));
    if (cmd === "git") return { status: 0, stdout: "https://github.com/owner/name.git\n" };
    if (cmd === "gh") return { status: gh ? 0 : 1 };
    if (makes) { const f = args.at(-1); writeFileSync(f, PRIVATE); writeFileSync(`${f}.pub`, pub()); }
    return { status: makes ? 0 : 1 };
  };
  return { home, confPath, said, ran, go: (yes = true) => main({ home, confPath, run, say: (t) => said.push(t), ask: async () => yes }), done: () => rmSync(home, { recursive: true }) };
}

test("only a whole public key is taken, never the private half", () => {
  assert.equal(publicKey(`${pub()}\n`), pub());
  for (const bad of ["", "hello", pub().slice(0, -12), b64("untrusted comment: x\nAAAA\n")]) assert.throws(() => publicKey(bad), /whole public key/);
  assert.throws(() => publicKey(PRIVATE), /PRIVATE half/);
});

test("the settings file changes only at the key, and another key is never replaced", () => {
  assert.equal(withKey(conf(), pub()), conf(pub()));
  assert.equal(withKey(conf(pub()), pub()), conf(pub()));
  assert.throws(() => withKey(conf(pub(9)), pub()), /different public key/);
  const real = readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8");
  if (!JSON.parse(real).plugins.updater.pubkey) assert.equal(JSON.parse(withKey(real, pub())).plugins.updater.pubkey, pub());
});

test("makes the key, writes the public half, and never prints the private one", async () => {
  const s = setup();
  await s.go();
  assert.equal(readFileSync(s.confPath, "utf8"), conf(pub()));
  const text = s.said.join("\n");
  assert.ok(!text.includes(PRIVATE) && !text.includes("VERY-SECRET"));
  assert.match(text, /New repository secret/);
  s.done();
});

test("run again, it keeps the key it finds", async () => {
  const s = setup();
  await s.go();
  const before = readFileSync(join(s.home, ".tauri/pluto.key"), "utf8");
  await s.go();
  assert.equal(s.ran.filter((c) => c.includes("signer generate")).length, 1);
  assert.equal(readFileSync(join(s.home, ".tauri/pluto.key"), "utf8"), before);
  s.done();
});

test("makes no new key when one is already in use somewhere else", async () => {
  const s = setup({ key: pub(9) });
  await assert.rejects(s.go(), /Put your saved pluto.key back/);
  assert.deepEqual(s.ran, []);
  s.done();
});

test("nothing changes when the key maker stops", async () => {
  const s = setup({ makes: false });
  await assert.rejects(s.go(), /Nothing was changed/);
  assert.equal(readFileSync(s.confPath, "utf8"), conf());
  s.done();
});

test("GitHub's secrets are set only after a yes, and the key is never on a command line", async () => {
  const no = setup({ gh: true });
  await no.go(false);
  assert.ok(!no.ran.some((c) => c.includes("secret set")));
  no.done();
  const yes = setup({ gh: true });
  await yes.go(true);
  assert.deepEqual(yes.ran.filter((c) => c.includes("secret set")), [
    "gh secret set TAURI_SIGNING_PRIVATE_KEY --repo owner/name",
    "gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo owner/name",
  ]);
  assert.ok(!yes.said.join("\n").includes("New repository secret"));
  yes.done();
});

test("reads the repository from its address", () => {
  for (const u of ["https://github.com/a/b-c.git\n", "git@github.com:a/b-c.git", "https://github.com/a/b-c"]) assert.equal(repoOf(u), "a/b-c");
  assert.equal(repoOf("http://localhost:1/x"), null);
});

test("an old home folder with .tauri already in it is fine", async () => {
  const s = setup();
  mkdirSync(join(s.home, ".tauri"));
  await s.go();
  s.done();
});
