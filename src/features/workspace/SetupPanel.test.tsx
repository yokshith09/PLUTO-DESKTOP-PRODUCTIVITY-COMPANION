import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { SetupPanel } from "./SetupPanel";
import { says } from "./Software";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const show = (project: string, folder: string | null = "E:/p") => render(<QueryClientProvider client={new QueryClient()}><SetupPanel project={project} folder={folder} /></QueryClientProvider>);

describe("Setup tab (FR-14)", () => {
  it("adds a step with a command to copy, ticks it, changes it, moves it and deletes it", async () => {
    const user = userEvent.setup();
    show("Steps");
    expect(await screen.findByText("No steps yet")).toBeTruthy();
    await user.type(screen.getByLabelText("Step"), "Install the packages");
    await user.type(screen.getByLabelText("Command to copy (optional)"), "pnpm install{Enter}");
    const copy = await screen.findByRole("button", { name: "Copy command: pnpm install" });
    await user.click(copy);
    expect(await navigator.clipboard.readText()).toBe("pnpm install");
    await user.type(screen.getByLabelText("Step"), "Read the docs{Enter}");
    await screen.findByText("Read the docs");
    await user.click(screen.getByRole("checkbox", { name: "Done: Install the packages" }));
    expect(await screen.findByText("1 of 2 done")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "More for step Read the docs" }));
    await user.click(await screen.findByRole("menuitem", { name: "Move up" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Setup steps" })).getAllByRole("listitem")[0]?.textContent).toContain("Read the docs"));
    await user.click(screen.getByRole("button", { name: "More for step Read the docs" }));
    await user.click(await screen.findByRole("menuitem", { name: "Change" }));
    const form = screen.getByRole("form", { name: "Change step" });
    await user.clear(within(form).getByLabelText("Step"));
    await user.type(within(form).getByLabelText("Step"), "Read the guide{Enter}");
    await screen.findByText("Read the guide");
    await user.click(screen.getByRole("button", { name: "More for step Read the guide" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Read the guide")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "More for step Read the guide" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("Read the guide")).toBeNull());
  });

  it("suggests from the project's files, adds only what is ticked, and shows what is on this computer", async () => {
    const user = userEvent.setup();
    show("Suggest");
    await user.click(await screen.findByRole("button", { name: "Look in the files" }));
    await user.click(await screen.findByRole("checkbox", { name: /Start it/ }));
    await user.click(screen.getByRole("button", { name: "Add 6 items" }));
    expect(await screen.findByText("Install the packages")).toBeTruthy();
    expect(screen.queryByText("Start it")).toBeNull();
    expect(await screen.findByText("20.11.0 is here. This project asks for >=22.")).toBeTruthy();
    expect(screen.getByText("Not found on this computer.")).toBeTruthy();
    // By hand, and out again.
    await user.selectOptions(screen.getByLabelText("Program"), "git");
    await user.click(screen.getByRole("button", { name: "Add program" }));
    expect(await screen.findByText("2.43.0")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove Git" }));
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByText("2.43.0")).toBeNull());
  });

  it("without a folder it says how to get suggestions, and problems are said in words", async () => {
    const user = userEvent.setup();
    const { unmount } = show("Bare", null);
    expect(await screen.findByText(/Link this project's folder/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Look in the files" })).toBeNull();
    unmount();
    const suggest = vi.spyOn(ipc, "setupSuggest").mockResolvedValue(null);
    show("Bare");
    await user.click(await screen.findByRole("button", { name: "Look in the files" }));
    await waitFor(() => expect(suggest).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Look in the files" })).toBeTruthy();
  });

  it("every state reads as a sentence", () => {
    const c = { tool: "node", label: "Node.js", want: ">=22", found: "22.1.0", state: "ok" as const };
    expect(says(c)).toBe("22.1.0, fits >=22");
    expect(says({ ...c, want: "" })).toBe("22.1.0");
    expect(says({ ...c, state: "unsure" })).toContain("can't compare");
    expect(says({ ...c, state: "unsure", found: null })).toContain("did not say");
    expect(says({ ...c, state: "missing", found: null })).toBe("Not found. This project asks for >=22.");
  });
});
