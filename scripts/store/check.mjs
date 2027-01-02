// Checks an installed Microsoft Store package of Pluto from the outside, the way an assistant or a
// git hook meets it (.github/workflows/store.yml, on a fresh Windows machine only: it starts Pluto
// and switches its login item on and off).
//
//   node scripts/store/check.mjs <package family name>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const family = process.argv[2];
const local = process.env.LOCALAPPDATA, roaming = process.env.APPDATA;
if (!family || !local || !roaming) { console.error("node scripts/store/check.mjs <package family name> (on Windows)"); process.exit(2); }
const data = join(local, "Packages", family, "LocalState");
const alias = join(local, "Microsoft", "WindowsApps", family, "pluto-desktop.exe");

const problems = [];
const check = (name, ok, more = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !more ? "" : `: ${more}`}`); if (!ok) problems.push(name); };
const run = (program, args, input = "") => spawnSync(program, args, { input, encoding: "utf8", timeout: 30_000 });
const pluto = () => run("tasklist", ["/fi", "imagename eq pluto.exe", "/nh"]).stdout.includes("pluto.exe");
const log = () => existsSync(join(data, "logs")) ? readdirSync(join(data, "logs")).filter((f) => f.startsWith("pluto")).map((f) => readFileSync(join(data, "logs", f), "utf8")).join("\n") : "";
const starts = () => log().split("Pluto started").length - 1;

// 1. It starts from the Start menu and keeps its data in the package's own folder.
const before = starts();
run("explorer.exe", [`shell:AppsFolder\\${family}!Pluto`]);
for (let i = 0; i < 180 && !(starts() > before && existsSync(join(data, "pluto.db"))); i++) await sleep(500);
await sleep(3000);
check("starts, logs and opens its database in the package's folder", starts() > before && existsSync(join(data, "pluto.db")), log().slice(-2000) || "no log");
check("is still running a moment later", pluto());
check("took over what the website copy kept", log().includes("carried data over from the earlier folder"));
check("the website copy's data is still there", existsSync(join(roaming, "app.pluto.desktop", "pluto.db")));

// 2. Its command works for other programs, and the settings it writes are seen by them.
const probe = join(roaming, "pluto-store-probe");
rmSync(probe, { recursive: true, force: true });
mkdirSync(probe, { recursive: true });
writeFileSync(join(probe, "settings.json"), "before");
const said = run(alias, ["--store-check", join(probe, "settings.json")]);
let report = {};
try { report = JSON.parse(said.stdout); } catch { /* reported below */ }
console.log(said.stdout || said.stderr || said.error);
check("its command starts it from another program", report.family === family, String(said.error ?? said.stderr));
check("gives assistants a path without the version", report.program?.toLowerCase() === alias.toLowerCase(), report.program);
check("uses the same data folder from its command", report.data_dir?.toLowerCase() === data.toLowerCase(), report.data_dir);
check("can switch opening at login on and off", report.login?.on?.Ok === true && report.login.seen_on && report.login.off?.Ok === false && !report.login.seen_off, JSON.stringify(report.login));
check("Windows accepts its notification", report.notification && "Ok" in report.notification, JSON.stringify(report.notification));
check("a changed settings file is seen outside", readFileSync(join(probe, "settings.json"), "utf8") === "written by Pluto");
check("a file nobody else would see is refused", typeof report.new_file?.Err === "string" && !existsSync(join(probe, "new.json")), JSON.stringify(report.new_file));
rmSync(probe, { recursive: true, force: true });

// 3. The two ways assistants and git use it.
const hello = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } } };
const bridge = run(alias, ["--mcp-bridge", "--assistant", "claude-code"], `${JSON.stringify(hello)}\n`);
check("answers an assistant over its command", bridge.stdout?.includes('"serverInfo"'), `${bridge.error ?? ""} ${bridge.stdout} ${bridge.stderr}`);
const bash = "C:\\Program Files\\Git\\bin\\bash.exe";
const hook = run(bash, ["-c", `"${alias.replaceAll("\\", "/")}" --react git_commit --assistant git`]);
check("runs from a git hook", hook.status === 0, `${hook.status} ${hook.error ?? ""} ${hook.stderr}`);

if (problems.length) { console.error(`\n${problems.length} failed`); process.exit(1); }
console.log("\nThe package works.");
