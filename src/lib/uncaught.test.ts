import { afterEach, describe, expect, it, vi } from "vitest";
import { logUncaught } from "./uncaught";

describe("logUncaught", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
    vi.restoreAllMocks();
  });

  function setup() {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(logUncaught(window));
    return spy;
  }

  function reject(reason: unknown) {
    const event = new Event("unhandledrejection");
    Object.assign(event, { reason });
    window.dispatchEvent(event);
  }

  it("logs only the message for Error values on error and unhandledrejection", () => {
    const spy = setup();
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("disk full") }));
    reject(new Error("timeout"));
    expect(spy).toHaveBeenNthCalledWith(1, "Pluto: unexpected error:", "disk full");
    expect(spy).toHaveBeenNthCalledWith(2, "Pluto: unexpected error:", "timeout");
  });

  it("logs only the message for plain objects with a string message such as AppError", () => {
    const spy = setup();
    const appError = { code: "DB", message: "Could not save.", secret: "private note" };
    reject(appError);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("Pluto: unexpected error:", "Could not save.");
  });

  it("caps logged messages at 200 characters", () => {
    const spy = setup();
    const long = "x".repeat(250);
    reject(new Error(long));
    expect(spy).toHaveBeenCalledWith("Pluto: unexpected error:", "x".repeat(200));
  });

  it("logs unknown for bare strings and other values", () => {
    const spy = setup();
    reject("private diary text");
    reject(42);
    reject(null);
    reject({ code: "INTERNAL" });
    reject({ message: 123 });
    reject(["message"]);
    window.dispatchEvent(new ErrorEvent("error", { error: "private task text" }));
    for (let i = 1; i <= 7; i += 1) {
      expect(spy).toHaveBeenNthCalledWith(i, "Pluto: unexpected error:", "unknown");
    }
  });
});
