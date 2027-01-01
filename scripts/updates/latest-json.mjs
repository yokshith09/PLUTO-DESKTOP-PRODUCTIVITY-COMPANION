// Writes latest.json, the one file Pluto's updater asks for (FR-36, desktop-pet-docs/UPDATES.md).
// The release workflow runs it over the built installers, before it uploads them.
//
//   node scripts/updates/latest-json.mjs --dir dist --tag v0.8.0 --repo owner/name
//
// A package counts only if its signature (`<file>.sig`) sits beside it. With no signatures at all
// (no signing key yet) it writes nothing and says so: the release works as before, without updates.
import { Buffer } from "node:buffer";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { URL, fileURLToPath } from "node:url";

const text64 = (s) => Buffer.from(s.trim(), "base64").toString("utf8");
/** The key's number: bytes 2 to 10 of a minisign key or signature (its second line). */
function keyId(file64) {
  const line = text64(file64).split("\n")[1] ?? "";
  const bytes = Buffer.from(line.trim(), "base64");
  if (bytes.length < 42) throw new Error("that is not a minisign key or signature");
  return bytes.subarray(2, 10).toString("hex");
}
const signedVersion = (sig64) => /\tversion:([^\t\n]+)/.exec(text64(sig64))?.[1];

/** Which computers a package is for. `arch` of the Mac package comes from its .dmg's name. */
export function targetsOf(name, macArch) {
  if (/_x64-setup\.exe$/.test(name)) return ["windows-x86_64-nsis", "windows-x86_64"];
  if (/_arm64-setup\.exe$/.test(name)) return ["windows-aarch64-nsis", "windows-aarch64"];
  if (/_x64_.*\.msi$/.test(name)) return ["windows-x86_64-msi"];
  if (/_arm64_.*\.msi$/.test(name)) return ["windows-aarch64-msi"];
  if (/\.app\.tar\.gz$/.test(name)) {
    if (macArch === "universal") return ["darwin-aarch64", "darwin-x86_64"];
    return [`darwin-${macArch}`];
  }
  return [];
}

export function macArchOf(names) {
  const dmg = names.find((n) => /_(aarch64|x64|universal)\.dmg$/.test(n));
  const arch = dmg && /_(aarch64|x64|universal)\.dmg$/.exec(dmg)[1];
  return arch === "x64" ? "x86_64" : arch;
}

/** The file's content, or null when nothing was signed. Throws when something doesn't fit. */
export function latestJson({ files, version, tag, repo, pubkey, news, date }) {
  const signed = files.filter((f) => f.signature);
  if (signed.length === 0) return null;
  if (!pubkey) throw new Error("the installers are signed, but tauri.conf.json has no public key");
  const macArch = macArchOf(files.map((f) => f.name));
  const platforms = {};
  for (const { name, signature } of signed) {
    if (keyId(signature) !== keyId(pubkey)) {
      throw new Error(`${name} was signed with a key that doesn't belong to the public key in tauri.conf.json; Pluto would refuse it`);
    }
    const v = signedVersion(signature);
    if (v !== version) throw new Error(`${name} was signed as version ${v ?? "(none)"}, not ${version}`);
    const targets = targetsOf(name, macArch);
    if (targets.length === 0 || targets.includes("darwin-undefined")) throw new Error(`which computer is ${name} for?`);
    for (const target of targets) {
      platforms[target] = { signature: signature.trim(), url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}` };
    }
  }
  for (const os of ["windows-x86_64", "darwin-"]) {
    if (!Object.keys(platforms).some((t) => t.startsWith(os))) throw new Error(`no signed package for ${os}`);
  }
  const entry = news.find((n) => n.version === version);
  return { version, notes: entry ? [entry.title, ...entry.lines].join("\n") : "", pub_date: date, platforms };
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const at = process.argv.indexOf(`--${name}`);
    if (at < 0 || !process.argv[at + 1]) { console.error(`missing --${name}`); process.exit(2); }
    return process.argv[at + 1];
  };
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const conf = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
  const news = JSON.parse(readFileSync(join(root, "src/features/whatsnew/notes.json"), "utf8"));
  const dir = arg("dir");
  const files = walk(dir).filter((p) => !p.endsWith(".sig")).map((p) => ({
    name: basename(p), signature: existsSync(`${p}.sig`) ? readFileSync(`${p}.sig`, "utf8") : null,
  }));
  try {
    const latest = latestJson({
      files, news, version: conf.version, tag: arg("tag"), repo: arg("repo"),
      pubkey: conf.plugins?.updater?.pubkey, date: new Date().toISOString(),
    });
    if (!latest) console.log("Nothing is signed: this release has no automatic updates (no latest.json).");
    else {
      writeFileSync(join(dir, "latest.json"), `${JSON.stringify(latest, null, 2)}\n`);
      console.log(`latest.json: Pluto ${latest.version} for ${Object.keys(latest.platforms).join(", ")}`);
    }
  } catch (e) {
    console.error(`latest.json: ${e.message}`);
    process.exit(1);
  }
}
