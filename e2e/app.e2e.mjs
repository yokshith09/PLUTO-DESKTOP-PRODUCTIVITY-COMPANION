// The everyday path through the real app, on a fresh data folder (see e2e/run.mjs).
// One file, run in order: later steps rely on what earlier ones created, and the last step
// restarts Pluto to prove it was all saved.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Builder, By, Key, until } from "selenium-webdriver";

const WAIT = 15_000;
let driver;

async function start() {
  // A restart right after a quit can race the single-instance guard (the old process is still
  // closing), so try a few times.
  for (let attempt = 1; ; attempt++) {
    try {
      await open();
      return;
    } catch (e) {
      await driver?.quit().catch(() => {});
      driver = undefined;
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function open() {
  driver = await new Builder()
    .usingServer("http://127.0.0.1:4444/")
    // `webviewOptions` tells Microsoft's Edge driver (Windows) that this is a WebView2 app, so
    // it passes its debugging flags to the web view instead of to Pluto's own command line.
    // Other systems ignore it.
    .withCapabilities({ browserName: "wry", "tauri:options": { application: process.env.PLUTO_BINARY, webviewOptions: {} } })
    .build();
  // Pluto has two windows (the dashboard and the pet). Work in the dashboard.
  const deadline = Date.now() + WAIT;
  while (Date.now() < deadline) {
    for (const handle of await driver.getAllWindowHandles()) {
      await driver.switchTo().window(handle);
      if ((await driver.getTitle()) === "Pluto") return;
    }
    await driver.sleep(250);
  }
  throw new Error("The Pluto dashboard window never appeared");
}

const q = (s) => `"${s}"`;
const find = (xpath) => driver.wait(until.elementLocated(By.xpath(xpath)), WAIT);
const visible = async (xpath) => driver.wait(until.elementIsVisible(await find(xpath)), WAIT);
const byLabel = (label) => visible(`//*[@aria-label=${q(label)}]`);
// The innermost element whose whole text contains `t` (text can be split across nodes).
const text = (t) => visible(`//*[contains(normalize-space(.), ${q(t)}) and not(*[contains(normalize-space(.), ${q(t)})])]`);
/** Click what `xpath` finds, finding it again if the page re-rendered it in between. */
async function click(xpath) {
  for (let attempt = 1; ; attempt++) {
    try {
      await (await visible(xpath)).click();
      return;
    } catch (e) {
      if (attempt === 5 || e?.name !== "StaleElementReferenceError") throw e;
      await driver.sleep(200);
    }
  }
}
const xButton = (t) => `//button[normalize-space(.)=${q(t)} or @aria-label=${q(t)}]`;
const xSidebar = (name) => `//aside//button[starts-with(normalize-space(.), ${q(name)})]`;
const gone = async (xpath) => driver.wait(async () => (await driver.findElements(By.xpath(xpath))).length === 0, WAIT);

/** Private memory of Pluto and its web view processes by kind, in MB. */
function memory() {
  const ask = "Get-CimInstance Win32_Process -Filter \"Name='pluto.exe' OR Name='msedgewebview2.exe'\" | Select-Object Name,CommandLine,PrivatePageCount | ConvertTo-Json -Compress";
  const list = [JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command", ask], { encoding: "utf8" }))].flat();
  const out = { total: 0 };
  for (const p of list) {
    const kind = p.Name === "pluto.exe" ? "pluto" : (/--type=([\w-]+)/.exec(p.CommandLine ?? "")?.[1] ?? "browser");
    const mb = Math.round(Number(p.PrivatePageCount) / 1048576);
    out[kind] = (out[kind] ?? 0) + mb;
    out.total += mb;
  }
  return out;
}

/** Processor use of the same processes over `ms`, by kind, in percent of one core. */
async function processor(ms) {
  const ask = "Get-CimInstance Win32_Process -Filter \"Name='pluto.exe' OR Name='msedgewebview2.exe'\" | Select-Object ProcessId,Name,CommandLine,KernelModeTime,UserModeTime | ConvertTo-Json -Compress";
  const read = () => new Map([JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command", ask], { encoding: "utf8" }))].flat().map((p) => [p.ProcessId, p]));
  const [from, t0] = [read(), Date.now()];
  await driver.sleep(ms);
  const [to, t1] = [read(), Date.now()];
  const out = { total: 0 };
  for (const [id, p] of to) {
    const old = from.get(id);
    if (!old) continue;
    const kind = p.Name === "pluto.exe" ? "pluto" : (/--type=([\w-]+)/.exec(p.CommandLine ?? "")?.[1] ?? "browser");
    const used = (Number(p.KernelModeTime) + Number(p.UserModeTime) - Number(old.KernelModeTime) - Number(old.UserModeTime)) / 1e4 / (t1 - t0) * 100;
    out[kind] = Math.round(((out[kind] ?? 0) + used) * 10) / 10;
    out.total = Math.round((out.total + used) * 10) / 10;
  }
  return out;
}

before(start);
after(async () => { await driver?.quit(); });

describe("Pluto, end to end", () => {
  it("welcomes a fresh install, asks who is using it, then opens on Today", async () => {
    await visible(`//h1[normalize-space(.)="Welcome to Pluto"]`);
    await click(xButton("Start"));
    // Since 0.5.2 a new install asks one question (FR-83) and then starts the tour on Today. The
    // test skips both, as a person in a hurry would; its later steps need the page free.
    await visible(`//h1[normalize-space(.)="What describes you best?"]`);
    await click(xButton("Skip"));
    await click(xButton("Skip tour"));
    await gone(`//*[@role="dialog" and @aria-label="Pluto tour"]`);
    await byLabel("Today’s agenda");
  });

  it("adds a task", async () => {
    await click(xSidebar("Tasks"));
    const input = await byLabel("New task");
    await input.sendKeys("E2E: write the report", Key.ENTER);
    await text("E2E: write the report");
  });

  it("writes a note that saves itself", async () => {
    await click(xSidebar("Notes"));
    await click(`//button[starts-with(normalize-space(.), "New note")]`);
    await (await byLabel("Title")).sendKeys("E2E note");
    await (await byLabel("Note")).sendKeys("Written by the end-to-end test.");
    await driver.sleep(1200); // autosave waits 500 ms after the last key
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    await text("E2E note");
  });

  it("logs a meeting and turns an action item into a task", async () => {
    await click(xSidebar("Meetings"));
    await click(`//button[starts-with(normalize-space(.), "New meeting")]`);
    await (await byLabel("Meeting title")).sendKeys("E2E sync");
    await click(xButton("Add action item"));
    await (await byLabel("Action item 1")).sendKeys("Send the recap");
    await text("Saved");
    await click(xButton("Convert to task"));
    await text("Task · Planned");
    await click(xButton("Back to meetings"));
    await byLabel("Open meeting “E2E sync”");
  });

  it("keeps everything after a restart, and does not welcome again", async () => {
    await driver.quit();
    driver = undefined;
    await new Promise((r) => setTimeout(r, 2000)); // let the old process finish closing
    await start();
    // Pluto reopens on the last page used; any page means it got past the welcome screen.
    await visible(xSidebar("Tasks"));
    await gone(`//h1[normalize-space(.)="Welcome to Pluto"]`);
    await click(xSidebar("Tasks"));
    await click(xButton("All"));
    await text("E2E: write the report");
    await text("Send the recap");
    await click(xSidebar("Notes"));
    await text("E2E note");
    await click(xSidebar("Meetings"));
    await byLabel("Open meeting “E2E sync”");
    assert.ok(true);
  });

  // Windows keeps the key, so what was written above must not be readable in the files.
  it("keeps the database encrypted on Windows", { skip: process.platform !== "win32" }, () => {
    const files = readdirSync(process.env.PLUTO_DATA_DIR).filter((f) => f.startsWith("pluto.db"));
    assert.ok(files.includes("pluto.db"));
    for (const f of files) {
      const bytes = readFileSync(join(process.env.PLUTO_DATA_DIR, f));
      assert.ok(!bytes.includes("SQLite format 3"), `${f} is a plain database`);
      assert.ok(!bytes.includes("E2E: write the report"), `${f} holds a readable task`);
    }
  });

  // For a person to read, not a limit: this runner draws without a graphics card, so the GPU
  // process says nothing about a real PC. The page's own process does.
  it("says how much memory each page takes on Windows", { skip: process.platform !== "win32" }, async () => {
    const seen = [];
    for (const page of ["Today", "Tasks", "Notes", "Time", "Character", "Today"]) {
      await click(xSidebar(page));
      await driver.sleep(8000);
      seen.push({ page, ...memory() });
    }
    console.table(seen);
  });

  // For a person to read: 120% of a core on the owner's PC with nobody touching Pluto (2027-01-02).
  it("says what Pluto costs the processor while nobody touches it on Windows", { skip: process.platform !== "win32" }, async () => {
    await click(xSidebar("Today"));
    await driver.sleep(5000);
    console.table([{ when: "idle, dashboard open", ...(await processor(15_000)) }]);
  });

  // Owner 2027-01-02: memory climbed with every switch. Pluto cleans up once you stop (useTidyMemory).
  it("gives memory back after a lot of switching on Windows", { skip: process.platform !== "win32" }, async () => {
    const round = async () => { for (const page of ["Tasks", "Notes", "Time", "Settings", "Today"]) { await click(xSidebar(page)); await driver.sleep(150); } };
    const seen = [{ when: "before", ...memory() }];
    for (let i = 0; i < 6; i++) await round();
    seen.push({ when: "right after 30 switches", ...memory() });
    await driver.sleep(12_000);
    seen.push({ when: "12 s later", ...memory() });
    console.table(seen);
    const gpu = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\").CommandLine"], { encoding: "utf8" });
    assert.ok(gpu.includes("--force_low_power_gpu"), "the web view didn't get Pluto's own flags");
    assert.ok(seen[2].renderer <= seen[0].renderer + 40, `the pages kept ${seen[2].renderer - seen[0].renderer} MB`);
  });
});
