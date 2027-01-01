// The early offers page (M-PROOF): money can only be taken when both links and the promised date are in.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath, URL } from "node:url";

const script = fileURLToPath(new URL("./site-pages.py", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";
/** Loads the page builder without writing anything, with these settings, and prints three pages. */
function build(limits, worklog, readyBy) {
  const code = `
import importlib.util, json, sys
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("pages", sys.argv[1])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
m.PAY = {"limits": sys.argv[2], "worklog": sys.argv[3]}; m.READY_BY = sys.argv[4]
m.coming = lambda ids=None: ""
print(json.dumps({n: m.page(n) for n in ("early", "pricing", "privacy")}))
`;
  const r = spawnSync(python, ["-c", code, script, limits, worklog, readyBy], { encoding: "utf8" });
  return r.status === 0 ? JSON.parse(r.stdout) : { refused: r.stderr };
}
const A = "https://pay.example/a", B = "https://pay.example/b";

test("closed: no Buy button, no link to it, not counted, hidden from search engines", () => {
  const p = build("", "", "");
  assert.match(p.early, /name="robots" content="noindex"/);
  assert.match(p.early, /neither is for sale yet/);
  assert.doesNotMatch(p.early, /Buy early|data-offer-count/);
  assert.doesNotMatch(p.pricing + p.privacy, /early\.html/);
});

test("open: both buttons, the date with the refund promise, a link from Pricing, and the privacy page says it", () => {
  const p = build(A, B, "2027-04-30");
  assert.match(p.early, /href="https:\/\/pay\.example\/a" data-offer="limits"/);
  assert.match(p.early, /href="https:\/\/pay\.example\/b" data-offer="worklog"/);
  assert.match(p.early, /Neither is ready yet\.<\/b> Both are promised for 30 April 2027\. If yours isn't there by then[^.]*you get all your money back/);
  assert.match(p.early, /data-offer-count=/);
  assert.doesNotMatch(p.early, /noindex/);
  assert.match(p.pricing, /href="early\.html"/);
  assert.match(p.privacy, /id="offers"/);
});

test("half-filled settings, a bad link or a bad date stop the build", () => {
  for (const s of [[A, "", "2027-04-30"], [A, B, ""], ["", "", "2027-04-30"], [A, "http://pay.example", "2027-04-30"], [A, 'https://x" onclick="', "2027-04-30"], [A, B, "soon"]]) {
    assert.ok(build(...s).refused, s.join(" | "));
  }
});
