import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORIES, categoryStyle, inOrder } from "./categories";

const css = readFileSync(resolve(import.meta.dirname, "../../index.css"), "utf8");
const block = (sel: string) => css.slice(css.indexOf(`\n${sel} {`), css.indexOf("\n}", css.indexOf(`\n${sel} {`)));
const palette = (sel: string) => CATEGORIES.slice(0, -1).map((c) => new RegExp(`--cat-${c.toLowerCase()}: (#[0-9a-f]{6});`).exec(block(sel))?.[1] ?? "missing");

type V = [number, number, number];
const linear = (hex: string): V => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as V;
const mul = (m: V[], v: V): V => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V;
// Machado, Oliveira and Fernandes 2009, full severity.
const SIGHT: Record<string, V[]> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};
const oklab = (rgb: V): V => {
  const lms = mul([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb.map((c) => Math.min(1, Math.max(0, c))) as V).map(Math.cbrt) as V;
  return mul([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], lms);
};
const distance = (a: string, b: string, sight: string) => {
  const [x, y] = [a, b].map((h) => oklab(mul(SIGHT[sight] as V[], linear(h)))) as [V, V];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

describe("category colours", () => {
  it.each([":root", ".dark"])("neighbours in a stack can be told apart in %s, also with common colour blindness", (sel) => {
    const colours = palette(sel);
    expect(colours).not.toContain("missing");
    for (let i = 1; i < colours.length; i++) {
      const pair = [colours[i - 1] ?? "", colours[i] ?? ""] as const;
      expect(distance(...pair, "normal"), pair.join()).toBeGreaterThan(15);
      expect(distance(...pair, "protanopia"), pair.join()).toBeGreaterThan(8);
      expect(distance(...pair, "deuteranopia"), pair.join()).toBeGreaterThan(8);
    }
  });

  it("gives every category its own colour and keeps one order; an unknown one is grey", () => {
    expect(new Set(CATEGORIES.map((c) => categoryStyle(c).bar)).size).toBe(CATEGORIES.length);
    expect(categoryStyle("Whatever")).toBe(categoryStyle("Other"));
    expect(inOrder(["Other", "Notes", "Coding", "Notes", "Zzz"])).toEqual(["Coding", "Notes", "Other", "Zzz"]);
  });
});
