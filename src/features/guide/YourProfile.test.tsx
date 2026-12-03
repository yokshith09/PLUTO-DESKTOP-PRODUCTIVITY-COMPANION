import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc } from "@/ipc";
import { YourProfile } from "./YourProfile";
import { PROJECTS_PREF, ROLE_PREF, STUDENT_PACK_PREF } from "./roles";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("roles (owner 2026-12-03: picking a role didn't change the pages)", () => {
  it("picking a role clears an earlier tick, so the role's pages apply", async () => {
    const stored: Record<string, unknown> = { [ROLE_PREF]: "student", [STUDENT_PACK_PREF]: false, [PROJECTS_PREF]: true };
    vi.spyOn(ipc, "prefsGet").mockImplementation(async (k: string) => (stored[k] ?? null) as never);
    const set = vi.spyOn(ipc, "prefsSet").mockImplementation(async (k: string, v: unknown) => { stored[k] = v; return null as never; });
    render(<QueryClientProvider client={new QueryClient()}><YourProfile /></QueryClientProvider>);
    const radios = await screen.findAllByRole("radio");
    const other = radios.find((r) => r.getAttribute("aria-checked") === "false");
    if (!other) throw new Error("no other role");
    fireEvent.click(other);
    await waitFor(() => expect(set).toHaveBeenCalledWith(STUDENT_PACK_PREF, null));
    expect(set).toHaveBeenCalledWith(PROJECTS_PREF, null);
  });
});
