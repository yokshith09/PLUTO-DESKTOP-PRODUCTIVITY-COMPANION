// Launch smoke test (F1-27) for systems without a WebDriver for the app's webview (macOS):
// start the real binary on a fresh data folder, check that it stays up, opens its database
// and writes "Pluto started" to its log, then stop it.
//
//   node e2e/smoke.mjs [path-to-binary]
//
// It usually starts in a few seconds. One Windows run (2026-12-30) passed
// the old 30 s limit without saying why. The limit is now 90 s, so a slow machine and a real hang can
// be told apart: a start over 30 s passes with a warning, a failed one says how far it got.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const exe = process.platform === "win32" ? "pluto.exe" : "pluto";
const binary = resolve(process.argv[2] ?? join("target", "debug", exe));
if (!existsSync(binary)) {
  console.error(`No Pluto binary at ${binary}. Build it first: pnpm tauri build --debug --no-bundle`);
  process.exit(2);
}
const dataDir = mkdtempSync(join(tmpdir(), "pluto-smoke-"));
/** Stop Pluto and everything it started. On Windows the WebView2 browser process is a child of
 *  Pluto and survives a plain kill; the next launch on the same profile would then join it and
 *  ignore its own start-up flags (R11), so the whole tree goes. */
function stopTree(child) {
  if (process.platform === "win32" && child.pid) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill();
}
const app = spawn(binary, [], { stdio: "inherit", env: { ...process.env, PLUTO_DATA_DIR: dataDir } });
let exited = null;
app.on("exit", (code) => { exited = code ?? -1; });

const logText = () => {
  const dir = join(dataDir, "logs");
  if (!existsSync(dir)) return "";
  return readdirSync(dir).filter((f) => f.startsWith("pluto")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
};

const LIMIT = Number(process.env.SMOKE_LIMIT_MS) || 90_000;
const began = Date.now();
const seconds = () => ((Date.now() - began) / 1000).toFixed(1);
let ok = false;
while (exited === null && Date.now() - began < LIMIT) {
  if (existsSync(join(dataDir, "pluto.db")) && logText().includes("Pluto started")) { ok = true; break; }
  await sleep(250);
}
// It must still be running a moment later (no crash right after start).
const startedIn = seconds();
if (ok) await sleep(3000);
const alive = exited === null;
const took = seconds();
const reached = [
  `after ${took} s`,
  alive ? "still running" : `exited with code ${exited}`,
  existsSync(join(dataDir, "logs")) ? "log folder made" : "no log folder (never got as far as setup)",
  existsSync(join(dataDir, "pluto.db")) ? "database made" : "no database",
].join(", ");
const lastLog = logText().split("\n").slice(-40).join("\n");
stopTree(app);
// Wait for the whole process (and its WebView2 subprocess tree) to actually die before the next
// CI step runs: a step that returns while Windows is still tearing it down can leave an orphan
// that confuses the next launch (e.g. the e2e step's own WebDriver session).
for (let i = 0; i < 40 && exited === null; i++) await sleep(250);
const crashes = existsSync(join(dataDir, "logs")) ? readdirSync(join(dataDir, "logs")).filter((f) => f.startsWith("crash-")) : [];
try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* best effort */ }

const problems = [
  !ok && "the app never opened its database and logged 'Pluto started' in time",
  ok && !alive && `the app exited by itself (code ${exited})`,
  crashes.length > 0 && `crash reports were written: ${crashes.join(", ")}`,
].filter(Boolean);
if (problems.length) {
  console.error(`Smoke test failed: ${problems.join("; ")}`);
  console.error(`How far it got: ${reached}`);
  if (lastLog.trim()) console.error(`Last log lines:\n${lastLog}`);
  process.exit(1);
}
if (Number(startedIn) > 30) console.log(`::warning::Pluto took ${startedIn} s to start (usually a few seconds)`);
console.log(`Smoke test passed: Pluto started in ${startedIn} s, opened its database, logged, and stayed up.`);
