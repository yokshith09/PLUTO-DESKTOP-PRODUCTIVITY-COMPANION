import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { test } from "node:test";
import { latestJson, macArchOf, targetsOf } from "./latest-json.mjs";

const b64 = (s) => Buffer.from(s).toString("base64");
const key = (id) => b64(`untrusted comment: minisign public key\n${Buffer.concat([Buffer.from("Ed"), Buffer.alloc(8, id), Buffer.alloc(32, 7)]).toString("base64")}\n`);
const sig = (id, version) =>
  b64(`untrusted comment: signature\n${Buffer.concat([Buffer.from("ED"), Buffer.alloc(8, id), Buffer.alloc(64, 7)]).toString("base64")}\ntrusted comment: timestamp:1\tfile:x\tversion:${version}\nAAAA\n`);
const build = (id = 1, version = "0.8.0") => [
  { name: "Pluto_0.8.0_x64-setup.exe", signature: sig(id, version) },
  { name: "Pluto_0.8.0_x64_en-US.msi", signature: sig(id, version) },
  { name: "Pluto-Windows-Setup.exe", signature: null },
  { name: "Pluto_0.8.0_aarch64.dmg", signature: null },
  { name: "Pluto.app.tar.gz", signature: sig(id, version) },
];
const base = { version: "0.8.0", tag: "v0.8.0", repo: "owner/name", pubkey: key(1), date: "2027-01-01T00:00:00.000Z", news: [{ version: "0.8.0", title: "Calmer", lines: ["One.", "Two."] }] };

test("each kind of installer gets its own download", () => {
  const latest = latestJson({ ...base, files: build() });
  assert.equal(latest.version, "0.8.0");
  assert.equal(latest.notes, "Calmer\nOne.\nTwo.");
  assert.deepEqual(Object.keys(latest.platforms).sort(), ["darwin-aarch64", "windows-x86_64", "windows-x86_64-msi", "windows-x86_64-nsis"]);
  assert.equal(latest.platforms["windows-x86_64-msi"].url, "https://github.com/owner/name/releases/download/v0.8.0/Pluto_0.8.0_x64_en-US.msi");
  assert.equal(latest.platforms["darwin-aarch64"].url, "https://github.com/owner/name/releases/download/v0.8.0/Pluto.app.tar.gz");
});

test("without the signing key there is no file and no error", () => {
  assert.equal(latestJson({ ...base, pubkey: "", files: build().map((f) => ({ ...f, signature: null })) }), null);
});

test("a mix-up is caught before anyone downloads it", () => {
  assert.throws(() => latestJson({ ...base, files: build(2) }), /doesn't belong to the public key/);
  assert.throws(() => latestJson({ ...base, files: build(1, "0.7.4") }), /signed as version 0.7.4/);
  assert.throws(() => latestJson({ ...base, pubkey: "", files: build() }), /no public key/);
  assert.throws(() => latestJson({ ...base, files: build().slice(0, 4) }), /no signed package for darwin/);
});

test("names tell which computer a package is for", () => {
  assert.equal(macArchOf(["Pluto_0.8.0_x64.dmg"]), "x86_64");
  assert.deepEqual(targetsOf("Pluto.app.tar.gz", "universal"), ["darwin-aarch64", "darwin-x86_64"]);
  assert.deepEqual(targetsOf("something.zip", "aarch64"), []);
});
