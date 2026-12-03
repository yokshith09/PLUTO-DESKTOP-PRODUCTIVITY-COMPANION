import { describe, expect, it } from "vitest";
import { walkFrom } from "./walk";

describe("walking while following the pointer", () => {
  it("walks the way it moves when fast enough, stands when slow", () => {
    expect(walkFrom(3, 30)).toBe(null);
    expect(walkFrom(30, 30)).toBe("right");
    expect(walkFrom(-30, 30)).toBe("left");
    // Physical pixels on a 150 % screen count as fewer CSS pixels.
    expect(walkFrom(4.5, 30, 1.5)).toBe(null);
    expect(walkFrom(9, 30, 1.5)).toBe("right");
    expect(walkFrom(30, 0)).toBe(null);
  });
});
