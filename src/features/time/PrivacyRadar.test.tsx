import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/usePluto", () => ({
  useUsage: () => ({ data: { domains: [
    { domain: "news.example", browser: "Chrome", category: "News", total_seconds: 900, sessions: 3, is_tracker: false },
    { domain: "ads.example", browser: "Chrome", category: "Ads", total_seconds: 120, sessions: 1, is_tracker: true },
  ] } }),
}));
import { PrivacyRadar } from "./PrivacyRadar";

afterEach(cleanup);

describe("privacy radar report (P5 item 5)", () => {
  it("opens a full report of every site, trackers first, with copy and save", async () => {
    const user = userEvent.setup();
    render(<PrivacyRadar from={Date.UTC(2026, 10, 23)} to={Date.UTC(2026, 10, 30)} enabled />);
    await user.click(screen.getByRole("button", { name: "Full report" }));
    const table = await screen.findByRole("table", { name: "Sites in this period" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^ads\.example.*Yes$/), expect.stringMatching(/^news\.example.*Not on the list$/)]);
    expect(screen.getByRole("button", { name: /Copy as text/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Save as spreadsheet/ })).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getByText(/not proven clean/)).toBeTruthy();
  });
});
