import { afterEach, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { AutoDeleteSettings } from "./AutoDeleteSettings";

afterEach(cleanup);

it("keeps its controls when it draws again, so a choice or the keyboard's place is never lost", async () => {
  const client = new QueryClient();
  for (const bare of [true, false]) {
    const page = () => <QueryClientProvider client={client}><AutoDeleteSettings bare={bare} /></QueryClientProvider>;
    const { rerender, unmount } = render(page());
    const before = await screen.findByRole("combobox", { name: "Move completed tasks to the Bin after" });
    rerender(page());
    expect(screen.getByRole("combobox", { name: "Move completed tasks to the Bin after" })).toBe(before);
    unmount();
  }
});
