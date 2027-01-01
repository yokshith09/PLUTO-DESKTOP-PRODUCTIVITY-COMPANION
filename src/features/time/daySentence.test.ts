import { describe, expect, it } from "vitest";
import { daySentence, rangeSentence } from "./daySentence";

const H = 3600, M = 60;
const top = { app: "VS Code", seconds: 2 * H + 49 * M, categories: [] };
const day = { total: 5 * H + 53 * M, focused: 3 * H + 10 * M, top, weekday: "Friday", usual: { seconds: 5 * H + 13 * M, days: 4 }, finished: false };

describe("a day in a sentence", () => {
  it("says the total, the focus, the top app and the difference from usual", () => {
    expect(daySentence(day)).toBe("5h 53m on the computer, 3h 10m focused. Most in VS Code (2h 49m). In all, 40m more than your usual Friday by this time.");
    expect(daySentence({ ...day, usual: { seconds: 7 * H, days: 2 }, finished: true })).toContain("1h 7m less than your usual Friday.");
    expect(daySentence({ ...day, usual: { seconds: 5 * H + 50 * M, days: 2 } })).toContain("About the same as your usual Friday by this time.");
  });
  it("compares with nothing when there is no usual, and leaves out focus that wasn't there", () => {
    expect(daySentence({ ...day, usual: null, focused: 0 })).toBe("5h 53m on the computer. Most in VS Code (2h 49m).");
  });
  it("is plain about an empty day", () => {
    expect(daySentence({ ...day, total: 0 })).toBe("Nothing recorded yet today.");
    expect(daySentence({ ...day, total: 0, finished: true })).toBe("Nothing was recorded on this day.");
  });
  it("averages several days over the ones with time only", () => {
    expect(rangeSentence({ total: 20 * H, focused: 0, top, days: 7, tracked: 4 })).toBe("20h on the computer in the last 7 days. Most in VS Code (2h 49m). That is about 5h on each of the 4 days with time.");
    expect(rangeSentence({ total: 0, focused: 0, top: undefined, days: 30, tracked: 0 })).toBe("Nothing was recorded in the last 30 days.");
  });
});
