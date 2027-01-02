import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { ALIAS, identity, layOut, manifest, STARTUP_TASK, storeVersion, TEST_IDENTITY } from "./package.mjs";

const root = resolve(import.meta.dirname, "../..");

test("the Store's number is one major higher, ends in 0, and always goes up", () => {
  assert.equal(storeVersion("0.7.4"), "1.7.4.0");
  assert.equal(storeVersion("1.0.0"), "2.0.0.0");
  for (const bad of ["", "0.7", "0.7.4-beta", "0.7.4.1", "v0.7.4", "0.70000.0"]) assert.throws(() => storeVersion(bad), bad);
});

test("who publishes is either complete or the test identity", () => {
  assert.equal(identity({}), TEST_IDENTITY);
  const all = { STORE_IDENTITY_NAME: "a", STORE_PUBLISHER: "CN=b", STORE_PUBLISHER_NAME: "c", STORE_DISPLAY_NAME: "d" };
  assert.deepEqual(identity(all), { name: "a", publisher: "CN=b", publisherName: "c", displayName: "d" });
  for (const key of Object.keys(all)) assert.throws(() => identity({ ...all, [key]: "" }), /all four/);
});

test("the manifest and the program use the same names", () => {
  const rust = readFileSync(join(root, "src-tauri/src/store.rs"), "utf8");
  assert.equal(/const ALIAS: &str = "([^"]+)"/.exec(rust)?.[1], ALIAS);
  assert.equal(/const STARTUP_TASK: &str = "([^"]+)"/.exec(rust)?.[1], STARTUP_TASK);
  const text = manifest({ version: "0.8.0", description: "Small & big", who: { ...TEST_IDENTITY, publisherName: 'A <b> "c"' } });
  assert.match(text, new RegExp(`Alias="${ALIAS}"`));
  assert.match(text, new RegExp(`TaskId="${STARTUP_TASK}" Enabled="false"`));
  assert.match(text, /Version="1\.8\.0\.0"/);
  assert.match(text, /A &lt;b&gt; &quot;c&quot;/);
  assert.match(text, /Small &amp; big/);
});

test("the package holds the program, every file the installers carry, and the pictures", () => {
  const dir = mkdtempSync(join(tmpdir(), "pluto-store-"));
  try {
    const pictures = join(dir, "pictures"), out = join(dir, "out"), exe = join(dir, "built.exe");
    mkdirSync(pictures);
    for (const name of ["StoreLogo.png", "Square44x44Logo.png", "Square150x150Logo.png"]) writeFileSync(join(pictures, name), "");
    writeFileSync(exe, "program");
    layOut({ exe, pictures, out, who: TEST_IDENTITY });
    const conf = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
    const files = Object.values(conf.bundle.resources);
    assert.ok(files.length > 50);
    for (const file of ["pluto.exe", "AppxManifest.xml", "Assets/StoreLogo.png", ...files]) assert.ok(existsSync(join(out, file)), file);
    assert.match(readFileSync(join(out, "AppxManifest.xml"), "utf8"), new RegExp(`Version="${storeVersion(conf.version).replaceAll(".", "\\.")}"`));
    assert.throws(() => layOut({ exe, pictures, out, who: TEST_IDENTITY }), /not empty/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
