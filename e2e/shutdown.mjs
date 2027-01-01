// Windows shutdown test (FR-27): start the real app on a fresh data folder, then send it what
// Windows sends every program when you shut down or sign out. Pluto must say yes, save, close its
// database and be gone, or Windows tells the person that "this app is preventing shutdown".
//
//   node e2e/shutdown.mjs [path-to-binary]
//
// Windows only: other systems skip it (macOS has no way to send a power-off to one app).
import { Buffer } from "node:buffer";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

if (process.platform !== "win32") {
  console.log("Shutdown test skipped: it needs Windows.");
  process.exit(0);
}
const binary = resolve(process.argv[2] ?? join("target", "debug", "pluto.exe"));
if (!existsSync(binary)) {
  console.error(`No Pluto binary at ${binary}. Build it first: pnpm tauri build --debug --no-bundle`);
  process.exit(2);
}
/** What FR-27 promises. Slower than this is a warning: test machines are slow. */
const PROMISED_MS = 1000;
/** About when Windows starts to complain about a program. Slower than this fails. */
const PATIENCE_MS = 5000;

const dataDir = mkdtempSync(join(tmpdir(), "pluto-shutdown-"));
const app = spawn(binary, [], { stdio: "inherit", env: { ...process.env, PLUTO_DATA_DIR: dataDir } });
let exited = null;
app.on("exit", (code) => { exited = code ?? -1; });
const logText = () => {
  const dir = join(dataDir, "logs");
  if (!existsSync(dir)) return "";
  return readdirSync(dir).filter((f) => f.startsWith("pluto")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
};

for (let i = 0; i < 360 && exited === null; i++) {
  if (existsSync(join(dataDir, "pluto.db")) && logText().includes("Pluto started")) break;
  await sleep(250);
}
await sleep(5000); // its windows are up and the page has loaded

// WM_QUERYENDSESSION (0x11) to every top-level window, then WM_ENDSESSION (0x16), as Windows does.
const script = `
$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class EndSession {
  delegate bool Each(IntPtr window, IntPtr extra);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr extra);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr answer);
  static List<IntPtr> Of(uint process) {
    var found = new List<IntPtr>();
    EnumWindows((window, extra) => { uint p; GetWindowThreadProcessId(window, out p); if (p == process) found.Add(window); return true; }, IntPtr.Zero);
    return found;
  }
  public static string Ask(uint process) {
    var windows = Of(process);
    int refused = 0, silent = 0;
    foreach (var window in windows) {
      IntPtr answer;
      if (SendMessageTimeout(window, 0x11, IntPtr.Zero, IntPtr.Zero, 2, ${PATIENCE_MS}, out answer) == IntPtr.Zero) silent++;
      else if (answer == IntPtr.Zero) refused++;
    }
    return windows.Count + " " + refused + " " + silent;
  }
  public static void End(uint process) {
    foreach (var window in Of(process)) {
      IntPtr answer;
      SendMessageTimeout(window, 0x16, (IntPtr)1, IntPtr.Zero, 2, ${PATIENCE_MS}, out answer);
    }
  }
}
"@
$pluto = Get-Process -Id ${app.pid}
$null = $pluto.Handle
$asked = [EndSession]::Ask(${app.pid})
$watch = [Diagnostics.Stopwatch]::StartNew()
[EndSession]::End(${app.pid})
$gone = $pluto.WaitForExit(15000)
Write-Output "RESULT $asked $gone $($watch.ElapsedMilliseconds)"
`;
const problems = [];
if (exited !== null) problems.push(`Pluto exited by itself before the test (code ${exited})`);
else {
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const ps = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], { encoding: "utf8", timeout: 90_000 });
  const m = /RESULT (\d+) (\d+) (\d+) (\w+) (\d+)/.exec(ps.stdout ?? "");
  if (!m) problems.push(`the shutdown messages could not be sent: ${ps.stderr || ps.stdout || ps.error}`);
  else {
    const [windows, refused, silent, ms] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[5])];
    if (windows === 0) problems.push("Pluto had no windows to ask");
    if (refused || silent) problems.push(`${refused} of ${windows} windows refused the shutdown and ${silent} never answered`);
    if (m[4] !== "True") problems.push("Pluto was still running 15 s after the shutdown message");
    else if (ms > PATIENCE_MS) problems.push(`Pluto took ${ms} ms to leave`);
    else if (ms > PROMISED_MS) console.log(`::warning::Pluto took ${ms} ms to leave (it promises ${PROMISED_MS} ms)`);
    console.log(`${windows} windows asked; Pluto was gone after ${ms} ms.`);
  }
}
await sleep(500);
const log = logText();
if (problems.length === 0) {
  if (!log.includes("Pluto closed; everything is saved")) problems.push("the log doesn't say that everything was saved");
  const wal = join(dataDir, "pluto.db-wal");
  if (existsSync(wal) && statSync(wal).size > 0) problems.push("the database was left open (its write-ahead log is not empty)");
}
if (exited === null) spawnSync("taskkill", ["/pid", String(app.pid), "/T", "/F"], { stdio: "ignore" });
await sleep(1500); // WebView2's own processes let go of the folder
try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* best effort */ }

if (problems.length) {
  console.error(`Shutdown test failed: ${problems.join("; ")}`);
  if (log.trim()) console.error(`Last log lines:\n${log.split("\n").slice(-30).join("\n")}`);
  process.exit(1);
}
console.log("Shutdown test passed: Pluto said yes, saved everything, closed its database and left.");
