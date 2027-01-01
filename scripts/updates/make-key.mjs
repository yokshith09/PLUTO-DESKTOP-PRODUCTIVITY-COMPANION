// Makes the key that signs Pluto's updates. The owner runs this on their own computer, once:
//
//   pnpm update-key
//
// The private half goes to <home>/.tauri/pluto.key and is never shown, copied or sent by this
// script, except straight to GitHub's own secrets through the owner's `gh`, and only after a yes.
// The public half goes into src-tauri/tauri.conf.json. Running it again is safe: it never makes a
// second key and never replaces one. See desktop-pet-docs/UPDATES.md.
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const SECRETS = { key: "TAURI_SIGNING_PRIVATE_KEY", password: "TAURI_SIGNING_PRIVATE_KEY_PASSWORD" };

/** The public key as it must stand in tauri.conf.json, or an error if this is anything else. */
export function publicKey(text) {
  const key = text.trim();
  const lines = Buffer.from(key, "base64").toString("utf8").split("\n");
  const body = Buffer.from(lines[1] ?? "", "base64");
  if (/secret|private/i.test(lines[0] ?? "")) throw new Error("That is the PRIVATE half. Nothing was written.");
  if (!/^[A-Za-z0-9+/]+=*$/.test(key) || !lines[0]?.startsWith("untrusted comment:") || body.length !== 42 || body.toString("latin1", 0, 2) !== "Ed") {
    throw new Error("That doesn't look like a whole public key. Nothing was written.");
  }
  return key;
}

/** tauri.conf.json with the public key in it; the rest of the file stays as it is, letter for letter. */
export function withKey(conf, key) {
  const now = JSON.parse(conf).plugins?.updater?.pubkey;
  if (now === key) return conf;
  if (now) throw new Error("tauri.conf.json already has a different public key. Installed copies of Pluto trust that one, so it was left alone.");
  const spots = conf.match(/"pubkey":\s*""/g) ?? [];
  if (spots.length !== 1) throw new Error("Couldn't find the one empty \"pubkey\" in tauri.conf.json.");
  const out = conf.replace(/"pubkey":\s*""/, () => `"pubkey": ${JSON.stringify(key)}`);
  if (JSON.parse(out).plugins.updater.pubkey !== key) throw new Error("The key did not end up in tauri.conf.json.");
  return out;
}

/** owner/name of a GitHub address, for `gh --repo`. */
export function repoOf(url) {
  return /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url.trim())?.[1] ?? null;
}

export async function main({
  home = homedir(), confPath = join(root, "src-tauri/tauri.conf.json"), say = console.log,
  run = (cmd, args, opts) => spawnSync(cmd, args, { stdio: "inherit", ...opts }), ask = askYes,
} = {}) {
  const file = join(home, ".tauri", "pluto.key");
  // Check the settings file first: a key must not be made when there is already another one in use.
  const conf = readFileSync(confPath, "utf8");
  if (existsSync(file)) {
    say(`You already have a key: ${file}\nIt is kept. A second one would cut off everybody who has the first.\n`);
  } else {
    if (JSON.parse(conf).plugins?.updater?.pubkey) {
      throw new Error("tauri.conf.json already has a public key, but its private half isn't on this computer. Put your saved pluto.key back; don't make a new one.");
    }
    mkdirSync(dirname(file), { recursive: true });
    say("Choose a long password and write it down first: nobody can recover it.\nNothing shows while you type. That is normal.\n");
    const cli = createRequire(join(root, "package.json")).resolve("@tauri-apps/cli/tauri.js");
    const made = run(process.execPath, [cli, "signer", "generate", "-w", file]);
    if (made.status !== 0 || !existsSync(file) || !existsSync(`${file}.pub`)) throw new Error("The key wasn't made. Nothing was changed.");
  }
  const key = publicKey(readFileSync(`${file}.pub`, "utf8"));
  const next = withKey(conf, key);
  if (next !== conf) writeFileSync(confPath, next);
  say("\n1. Done: the public half is in src-tauri/tauri.conf.json. It is safe to publish.");

  const url = run("git", ["-C", root, "remote", "get-url", "origin"], { stdio: ["ignore", "pipe", "ignore"] });
  const repo = repoOf(String(url.stdout ?? ""));
  const signedIn = repo && run("gh", ["auth", "status"], { stdio: "ignore" }).status === 0;
  let sent = false;
  if (signedIn && await ask(`\n2. Store the private key in the secrets of ${repo} on GitHub now?`)) {
    const fd = openSync(file, "r");
    const a = run("gh", ["secret", "set", SECRETS.key, "--repo", repo], { stdio: [fd, "inherit", "inherit"] });
    closeSync(fd);
    if (a.status === 0) {
      say("Now type the same password once more, for GitHub:");
      sent = run("gh", ["secret", "set", SECRETS.password, "--repo", repo]).status === 0;
    }
    if (!sent) say("GitHub didn't take both. Add them by hand:");
  }
  if (!sent) {
    say(`\n2. On GitHub, open the repository: Settings, Secrets and variables, Actions, New repository secret. Add two:
     ${SECRETS.key}  = everything inside ${file} (open it in Notepad)
     ${SECRETS.password}  = your password
   Copied text stays in clipboard histories (Windows + V, and Pluto's own). Delete it there afterwards.`);
  }
  say(`
3. Keep two copies of pluto.key and the password away from this computer: a password manager and a USB stick.
   If it is lost, no installed Pluto can ever update itself again.
4. Never send pluto.key to anybody, and never to an AI assistant. Nobody helping you needs it.
5. Commit the changed src-tauri/tauri.conf.json. The next release is signed.`);
}

async function askYes(question) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} (y/n) `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`\n${e.message}`); process.exitCode = 1; });
}
