// Bundles each server into one JavaScript file (server/dist/pluto-api.js, pluto-online.js), for pasting into
// Cloudflare's online editor (Workers & Pages → pluto-api → Edit code) when deploying without a
// terminal. `wrangler deploy` does not need these files. Run: pnpm build:server
// Also writes server/dist/tables.sql: every migration without comments, for pasting into D1's
// console. That console reads the paste as one line, so a `--` comment would swallow all that follows.
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
for (const [entry, file, what] of [
  ["src/index.ts", "pluto-api.js", "counting"],
  ["src/online.ts", "pluto-online.js", "account"],
]) {
  await build({
    entryPoints: [resolve(here, entry)],
    outfile: resolve(here, "dist", file),
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "neutral",
    legalComments: "none",
    banner: { js: `// Pluto ${what} server, bundled from server/src by \`pnpm build:server\`. Do not edit here.` },
    logLevel: "warning",
  });
  console.log(`server/dist/${file}`);
}

for (const [folder, file] of [["migrations", "tables.sql"], ["online/migrations", "online-tables.sql"]]) {
  const migrations = resolve(here, folder);
  const tables = readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => readFileSync(resolve(migrations, f), "utf8").replace(/--.*$/gm, "").replace(/\s+/g, " ").trim().replace(/; /g, ";\n"))
    .join("\n");
  writeFileSync(resolve(here, "dist", file), tables + "\n");
  console.log(`server/dist/${file}`);
}
