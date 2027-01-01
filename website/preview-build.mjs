// Runs before every upload of this folder (wrangler.jsonc, "build").
// Branch previews: `wrangler preview` sends _headers as if it were code, Cloudflare refuses it and the whole
// preview fails (github.com/cloudflare/workers-sdk/issues/15791). So a preview goes out without that file.
// The live site (branch main) and anybody's own computer keep it. Remove this once wrangler has the fix.
import { rmSync } from "node:fs";
import process from "node:process";

const branch = process.env.WORKERS_CI === "1" ? process.env.WORKERS_CI_BRANCH : undefined;
if (branch && branch !== "main") {
  rmSync("_headers", { force: true });
  process.stdout.write(`Preview of "${branch}": left out _headers (the live site keeps it).\n`);
}
