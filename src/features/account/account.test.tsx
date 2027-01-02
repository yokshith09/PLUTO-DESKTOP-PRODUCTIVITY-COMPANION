import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ipc, type Account } from "@/ipc";
import { AccountSection } from "./AccountSection";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const OUT: Account = { phase: "signed_out", email: null, joined_day: null, computers: [] };
const IN: Account = {
  phase: "signed_in", email: "sam@example.com", joined_day: "2027-01-02",
  computers: [{ os: "windows", last_day: "2027-01-02", this_one: true }, { os: "macos", last_day: "2026-12-30", this_one: false }],
};
const start = (a: Account) => {
  vi.spyOn(ipc, "accountLook").mockResolvedValue(a);
  const sent = vi.spyOn(ipc, "accountSendCode").mockResolvedValue(null);
  render(<QueryClientProvider client={new QueryClient()}><AccountSection /></QueryClientProvider>);
  return sent;
};
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const no = (message: string) => ({ code: "VALIDATION", message, field: "account" });

describe("Account in Settings, Profile", () => {
  it("a copy that can't sign in says so, and asks for nothing", async () => {
    start({ ...OUT, phase: "off" });
    expect(await screen.findByText("Signing in isn't open yet")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("is optional, says what is kept, and sends nothing before the address, the tick and the button", async () => {
    const sent = start(OUT);
    const email = await screen.findByLabelText("Sign in with your email");
    expect(screen.getByText(/everything on this computer works without an account/)).toBeTruthy();
    expect(screen.getByText(/Your address goes to Resend/)).toBeTruthy();
    fireEvent.change(email, { target: { value: " sam@example.com " } });
    expect(button("Email me a code").disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("I am 18 or over"));
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(button("Email me a code"));
    await screen.findByLabelText("Type the code from the email");
    expect(sent).toHaveBeenCalledExactlyOnceWith("sam@example.com", true);
  });

  it("a wrong code can be tried again, and the right one signs in", async () => {
    start(OUT);
    const signIn = vi.spyOn(ipc, "accountSignIn").mockRejectedValueOnce(no("That is not the code. Check the email and try again.")).mockResolvedValue(IN);
    fireEvent.change(await screen.findByLabelText("Sign in with your email"), { target: { value: "sam@example.com" } });
    fireEvent.click(screen.getByLabelText("I am 18 or over"));
    fireEvent.click(button("Email me a code"));
    const code = await screen.findByLabelText("Type the code from the email");
    expect(button("Sign in").disabled).toBe(true);
    fireEvent.change(code, { target: { value: "111 111" } });
    fireEvent.click(button("Sign in"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not the code/);
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(button("Sign in"));
    expect(await screen.findByText("sam@example.com")).toBeTruthy();
    expect(signIn).toHaveBeenLastCalledWith("123456");
    expect(screen.getByText(/Windows \(this one\).*Mac, last used/)).toBeTruthy();
  });

  it("signs out here or everywhere", async () => {
    start(IN);
    const out = vi.spyOn(ipc, "accountSignOut").mockRejectedValueOnce(no("Couldn't reach Pluto's server.")).mockResolvedValue(OUT);
    fireEvent.click(await screen.findByRole("button", { name: "Sign out everywhere" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn't reach/);
    expect(out).toHaveBeenLastCalledWith(true);
    fireEvent.click(button("Sign out"));
    expect(await screen.findByLabelText("Sign in with your email")).toBeTruthy();
    expect(out).toHaveBeenLastCalledWith(false);
  });

  it("deletes only after a second yes, and never claims it when it failed", async () => {
    start(IN);
    const del = vi.spyOn(ipc, "accountDelete").mockRejectedValueOnce(no("Couldn't reach Pluto's server.")).mockResolvedValue(OUT);
    fireEvent.click(await screen.findByRole("button", { name: "Delete account…" }));
    expect(del).not.toHaveBeenCalled();
    const box = within(screen.getByRole("dialog"));
    fireEvent.click(box.getByRole("button", { name: "Delete account" }));
    expect((await box.findByRole("alert")).textContent).toMatch(/Couldn't reach/);
    fireEvent.click(box.getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByLabelText("Sign in with your email")).toBeTruthy();
  });

  it("without a connection you stay signed in and can't delete", async () => {
    start({ ...OUT, phase: "offline", email: "sam@example.com" });
    expect(await screen.findByText(/can't be reached right now/)).toBeTruthy();
    expect(button("Delete account…").disabled).toBe(true);
    expect(button("Sign out").disabled).toBe(false);
  });
});
