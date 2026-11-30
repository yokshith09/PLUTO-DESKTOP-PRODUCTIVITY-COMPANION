import { describe, expect, it } from "vitest";
import { radarCsv, radarRows, radarText } from "./radarReport";

const site = (domain: string, s: number, tracker = false, category = "News") =>
  ({ domain, browser: "Chrome", category, total_seconds: s, sessions: 2, is_tracker: tracker });

describe("privacy radar report (P5 item 5)", () => {
  const rows = radarRows([site("news.example", 600), site("ads.example", 60, true, "Ads"), site("docs.example", 1200)]);

  it("puts known trackers first, then the most time", () => {
    expect(rows.map((r) => r.domain)).toEqual(["ads.example", "docs.example", "news.example"]);
  });

  it("exports a spreadsheet that can't run formulas", () => {
    const csv = radarCsv([...rows, { domain: "=cmd|x", category: "a,b", seconds: 0, visits: 1, tracker: false }]);
    expect(csv.split("\n")[0]).toBe("Site,Category,Minutes,Visits,Known ad or tracking company");
    expect(csv).toContain("ads.example,Ads,1,2,yes");
    expect(csv).toContain(`"'=cmd|x","a,b",0,1,not on the list`);
  });

  it("copies as text with the honest note", () => {
    const t = radarText(rows, "this week");
    expect(t).toContain("3 sites visited; 1 is a known ad or tracking company.");
    expect(t).toContain("! ads.example (Ads): 1 min, 2 visits");
    expect(t).toContain("not proven clean");
  });
});
