import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "..");
const IMPORT = /^(?:import|export)\s+(?!type\b)(?:[^;]*?from\s+)?["']([^"']+)["']/gm;

function find(from: string, name: string): string | null {
  const base = name.startsWith("@/") ? resolve(SRC, name.slice(2)) : name.startsWith(".") ? resolve(dirname(from), name) : null;
  if (!base) return null;
  return ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => base + e).find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

/** Every package the pet page loads, with the chain of files that brings it in. */
function packagesOf(entry: string): Map<string, string[]> {
  const from = new Map<string, string | null>([[entry, null]]);
  const packages = new Map<string, string[]>();
  const queue = [entry];
  for (let file = queue.shift(); file; file = queue.shift()) {
    for (const [, name = ""] of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const path = find(file, name);
      if (!path) {
        const chain: string[] = [];
        for (let f: string | null | undefined = file; f; f = from.get(f)) chain.push(f.slice(SRC.length + 1));
        if (!packages.has(name)) packages.set(name, chain);
      } else if (!from.has(path)) {
        from.set(path, file);
        if (/\.tsx?$/.test(path)) queue.push(path);
      }
    }
  }
  return packages;
}

// The pet window is open all day, so what it loads is memory people pay for all day. One import
// of a colour table once brought in the whole notes editor (found 2027-01-02: 1 MB of code).
describe("what the pet window loads", () => {
  it("leaves the dashboard's heavy parts to the dashboard", () => {
    const packages = packagesOf(resolve(SRC, "pet/main.tsx"));
    expect(packages.has("react")).toBe(true);
    const heavy = [...packages].filter(([name]) => /^(@tiptap\/|prosemirror|marked$|three|@radix-ui\/react-(dialog|dropdown-menu))/.test(name));
    expect(heavy.map(([name, chain]) => `${name} via ${chain.join(" < ")}`)).toEqual([]);
  });
});
