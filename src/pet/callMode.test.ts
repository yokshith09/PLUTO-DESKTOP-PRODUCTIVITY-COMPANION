import { describe, expect, it } from "vitest";
import { callOpacity, CALL_OPACITY } from "./callMode";

describe("call mode", () => {
  it("fades the pet during a call", () => expect(callOpacity(1, true)).toBe(CALL_OPACITY));
  it("never brightens a pet already fainter", () => expect(callOpacity(0.2, true)).toBe(0.2));
  it("leaves it alone otherwise", () => expect(callOpacity(0.8, false)).toBe(0.8));
});

import { parseCallMode } from "./callMode";
describe("call mode setting", () => {
  it("is on unless switched off", () => {
    expect(parseCallMode(null)).toBe(true);
    expect(parseCallMode(false)).toBe(false);
    expect(parseCallMode("x")).toBe(true);
  });
});
