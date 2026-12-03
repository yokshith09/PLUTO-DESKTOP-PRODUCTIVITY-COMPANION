import { describe, expect, it } from "vitest";
import { takePendingCommand } from "./transport";

describe("pending dashboard command (dashboard closed for real when put away)", () => {
  it("is nothing outside the app, so the browser preview and tests start normally", async () => {
    expect(await takePendingCommand()).toBeNull();
  });
});
