import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ipc, type Credential, type VaultStatus } from "@/ipc";
import { ymd } from "@/lib/dates";
import { SHOW_MS, dateLine } from "./CredentialRow";
import { EnvPanel } from "./EnvPanel";
import { VaultButton } from "./VaultButton";
import { VaultPage } from "./VaultPage";

// Radix checkboxes measure themselves; jsdom has no ResizeObserver.
class NoopObserver { observe() { /* no layout in jsdom */ } unobserve() { /* nothing */ } disconnect() { /* nothing */ } }
vi.stubGlobal("ResizeObserver", NoopObserver);

const SECRET = "canary-5d1e-value";
let client: QueryClient;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
const page = () => wrap(<VaultPage projects={["Shop", "Blog"]} onBack={() => undefined} />);
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const violations = async () => (await axe.run(screen.queryByRole("dialog") ?? document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "best-practice"] }, rules: { "color-contrast": { enabled: false }, region: { enabled: false }, "page-has-heading-one": { enabled: false }, "landmark-one-main": { enabled: false }, "heading-order": { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 140)}`);

beforeEach(async () => {
  client = new QueryClient();
  await ipc.vaultErase("ERASE");
  for (const c of await ipc.credentialList()) await ipc.credentialDelete(c.id);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
const secret = async (name = "API_KEY", value = SECRET, project = "Shop", rotate_by: string | null = null) => {
  if ((await ipc.vaultStatus()).state !== "open") await ipc.vaultCreate(null);
  return ipc.credentialSave({ id: null, project, name, rotate_by }, value);
};

describe("The vault (FR-13)", () => {
  it("is made without or with a password, and adds, shows, copies, changes and deletes a credential", async () => {
    const user = userEvent.setup();
    page();
    expect(await screen.findByRole("heading", { name: "Make your vault" })).toBeTruthy();
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Make the vault" }));
    expect(await screen.findByText("Nothing in the vault yet")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add the first one" }));
    const form = await screen.findByRole("form", { name: "Credential" });
    await user.type(within(form).getByLabelText("Name"), "API_KEY");
    await user.selectOptions(within(form).getByLabelText("Project"), "Shop");
    // Several lines stay several lines: a private key needs them.
    fireEvent.change(within(form).getByLabelText("Value"), { target: { value: `${SECRET}\nline two` } });
    expect(await violations()).toEqual([]);
    await user.click(within(form).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Value stored")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(SECRET);

    await user.click(screen.getByRole("button", { name: "Show API_KEY" }));
    expect((await screen.findByLabelText("Value of API_KEY")).textContent).toBe(`${SECRET}\nline two`);
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Hide API_KEY" }));
    expect(document.body.innerHTML).not.toContain(SECRET);
    // Copy goes past the page: nothing is written to the clipboard from here.
    const write = vi.spyOn(navigator.clipboard, "writeText");
    const copy = vi.spyOn(ipc, "vaultCopy");
    const reveal = vi.spyOn(ipc, "vaultReveal");
    await user.click(screen.getByRole("button", { name: "Copy API_KEY" }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    expect(reveal).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Change API_KEY" }));
    const change = await screen.findByRole("form", { name: "Credential" });
    await user.clear(within(change).getByLabelText("Name"));
    await user.type(within(change).getByLabelText("Name"), "API_TOKEN{Enter}");
    await screen.findByRole("button", { name: "Show API_TOKEN" });
    await user.click(screen.getByRole("button", { name: "Delete API_TOKEN" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Nothing in the vault yet")).toBeTruthy();
  });

  it("drops a shown value after 30 seconds, when it locks, when the page is hidden and when it is left", async () => {
    await secret();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const show = async () => { await user.click(await screen.findByRole("button", { name: "Show API_KEY" })); await screen.findByText(SECRET); };
    const { unmount } = page();
    await show();
    act(() => { vi.advanceTimersByTime(SHOW_MS + 1); });
    expect(screen.queryByText(SECRET)).toBeNull();

    await show();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    hidden.mockRestore();
    expect(screen.queryByText(SECRET)).toBeNull();

    await show();
    act(() => { window.dispatchEvent(new CustomEvent("pluto-command", { detail: "vault-locked" })); });
    expect(screen.queryByText(SECRET)).toBeNull();

    // An answer that comes back after the vault locked isn't shown.
    let answer: (v: string) => void = () => undefined;
    vi.spyOn(ipc, "vaultReveal").mockReturnValueOnce(new Promise((r) => { answer = r; }));
    await user.click(await screen.findByRole("button", { name: "Show API_KEY" }));
    act(() => { window.dispatchEvent(new CustomEvent("pluto-command", { detail: "vault-locked" })); });
    await act(async () => { answer(SECRET); await Promise.resolve(); });
    expect(screen.queryByText(SECRET)).toBeNull();

    await show();
    unmount();
    // And nothing the page keeps (every query's answer) has it.
    expect(JSON.stringify(client.getQueryCache().getAll().map((q) => q.state))).not.toContain(SECRET);
    expect(JSON.stringify(client.getMutationCache().getAll().map((m) => m.state))).not.toContain(SECRET);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SECRET);
  });

  it("locks, asks for the password, and says when it is wrong", async () => {
    const user = userEvent.setup();
    await secret();
    page();
    await user.click(await screen.findByRole("button", { name: "Set a password…" }));
    await user.type(screen.getByLabelText("New password"), "correct horse");
    await user.type(screen.getByLabelText("Repeat the password"), "correct house");
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The two passwords are not the same.");
    await user.clear(screen.getByLabelText("Repeat the password"));
    await user.type(screen.getByLabelText("Repeat the password"), "correct horse{Enter}");
    expect(await screen.findByText("On. The password is the only way in.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Lock now" }));
    expect(await screen.findByRole("heading", { name: "The vault is locked" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show API_KEY" })).toBeNull();
    await user.type(screen.getByLabelText("Vault password"), "wrong password{Enter}");
    expect((await screen.findByRole("alert")).textContent).toBe("That is not the vault's password.");
    await user.clear(screen.getByLabelText("Vault password"));
    await user.type(screen.getByLabelText("Vault password"), "correct horse{Enter}");
    expect(await screen.findByRole("button", { name: "Show API_KEY" })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Lock after"), "60");
    await waitFor(async () => expect((await ipc.vaultStatus()).lock_minutes).toBe(60));
  });

  it("says why it can't be opened, and starts again only after the word", async () => {
    const user = userEvent.setup();
    await secret();
    const status: VaultStatus = { state: "key_lost", has_password: false, backup: true, key_store: true, lock_minutes: 15 };
    const spy = vi.spyOn(ipc, "vaultStatus").mockResolvedValue(status);
    const { unmount } = page();
    expect(await screen.findByText(/no longer has the key to it/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Use the earlier copy" })).toBeNull();
    unmount();
    client = new QueryClient();
    spy.mockResolvedValue({ ...status, state: "damaged" });
    page();
    expect(await screen.findByText(/changed or damaged outside Pluto/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use the earlier copy" })).toBeTruthy();
    const erase = vi.spyOn(ipc, "vaultErase");
    await user.click(screen.getByRole("button", { name: /Start again/ }));
    const go = await screen.findByRole("button", { name: "Erase the vault" });
    expect((go as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText("Type ERASE to confirm"), "erase{Enter}");
    expect(erase).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText("Type ERASE to confirm"));
    await user.type(screen.getByLabelText("Type ERASE to confirm"), "ERASE{Enter}");
    await waitFor(() => expect(erase).toHaveBeenCalledWith("ERASE"));
  });

  it("without a place for the key it insists on a password", async () => {
    vi.spyOn(ipc, "vaultStatus").mockResolvedValue({ state: "none", has_password: false, backup: false, key_store: false, lock_minutes: 15 });
    page();
    expect(await screen.findByText(/no place to keep the key/)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect((screen.getByRole("button", { name: "Make the vault" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Time to change (FR-119)", () => {
  it("lists what is due within a week, counts it on the button, and a new value answers it", async () => {
    const user = userEvent.setup();
    await secret("OLD_KEY", "old", "Shop", inDays(3));
    await secret("FINE_KEY", "fine", "Blog", inDays(60));
    const { unmount } = wrap(<VaultButton onOpen={() => undefined} />);
    expect(await screen.findByLabelText("1 to change")).toBeTruthy();
    unmount();
    page();
    const list = await screen.findByRole("list", { name: "Time to change" });
    expect(within(list).getByText("OLD_KEY")).toBeTruthy();
    expect(within(list).queryByText("FINE_KEY")).toBeNull();
    await user.click(within(list).getByRole("button", { name: "Change OLD_KEY" }));
    await user.type(await screen.findByLabelText("New value"), "new one");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("list", { name: "Time to change" })).toBeNull());
    expect(screen.getByText(/Nothing needs changing this week/)).toBeTruthy();
  });
  it("says the date in words", () => {
    const c: Credential = { id: "1", project: "", name: "A", stored: true, in_env: false, changed_at: null, rotate_by: "2026-03-05", due: true };
    expect(dateLine(c, new Date("2026-03-05T20:00:00"))).toMatch(/^Change by /);
    expect(dateLine(c, new Date("2026-03-06T00:00:01"))).toMatch(/^Time to change it \(was /);
    expect(dateLine({ ...c, rotate_by: null })).toBeNull();
  });
});

describe("Environment of a project (FR-118)", () => {
  const env = (folder: string | null = "E:/code/shop") => wrap(<EnvPanel project="Shop" folder={folder} />);

  it("takes names only, warns about the ones without a value, and writes .env.example", async () => {
    const user = userEvent.setup();
    env();
    expect(await screen.findByText("No names yet")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Import names" }));
    await user.click(await screen.findByRole("checkbox", { name: /DEBUG/ }));
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Import 3 names" }));
    expect((await screen.findByText(/no value in the vault/)).textContent).toBe("3 names have no value in the vault.");
    expect((await ipc.vaultStatus()).state).toBe("none"); // no value asked for, no vault made
    await user.type(screen.getByLabelText("Name"), "REDIS_URL{Enter}");
    await screen.findByText("REDIS_URL");
    await user.click(screen.getByRole("button", { name: "Write .env.example" }));
    expect(await screen.findByLabelText("File")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Adds" })).getByText("REDIS_URL")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Write the file" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await ipc.envExample("Shop", false)).adds).toEqual([]);
  });

  it("puts values in the vault only when asked, and writes .env after showing what changes", async () => {
    const user = userEvent.setup();
    env();
    await user.click(await screen.findByRole("button", { name: "Import names" }));
    await user.click(await screen.findByRole("radio", { name: /put their values/ }));
    await user.click(await screen.findByRole("button", { name: "Make the vault" }));
    await user.click(await screen.findByRole("button", { name: /^Import \d names$/ }));
    expect(await screen.findByText(/no value in the vault\.$/)).toBeTruthy();
    const key = (await ipc.credentialList()).find((c) => c.name === "STRIPE_KEY") as Credential;
    await ipc.credentialSave({ id: key.id, project: "Shop", name: "STRIPE_KEY", rotate_by: null }, "a new one");

    await user.click(screen.getByRole("button", { name: "Write .env" }));
    expect((await screen.findByLabelText("File")).textContent).toBe("E:\\code\\shop\\.env");
    expect(within(screen.getByRole("list", { name: "Replaces" })).getByText("STRIPE_KEY")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "No value in the vault" })).getByText("MAIL_TOKEN")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("a new one");
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Update the file" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Write .env" }));
    expect(await screen.findByText(/There is nothing to write/)).toBeTruthy();
  });

  it("needs a second yes when Git may pick the file up, and asks again when something changed", async () => {
    const user = userEvent.setup();
    await secret("API_KEY", "v");
    const plan = { ...(await ipc.envPlan("Shop")), git: "tracked" as const };
    vi.spyOn(ipc, "envPlan").mockResolvedValue(plan);
    const write = vi.spyOn(ipc, "envWrite").mockRejectedValueOnce({ code: "CONFLICT", message: "Something changed since you looked. Check the list and try again." });
    env();
    await user.click(await screen.findByRole("button", { name: "Write .env" }));
    expect(await screen.findByText(/Git already keeps this file/)).toBeTruthy();
    const go = () => screen.getByRole("button", { name: "Update the file" }) as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: "Write it anyway" }));
    await user.click(go());
    expect(write).toHaveBeenCalledWith("Shop", plan, true);
    await waitFor(() => expect(go().disabled).toBe(true));
  });

  it("with the vault locked it says so and opens it from there", async () => {
    const user = userEvent.setup();
    await secret();
    await ipc.vaultLock();
    env();
    expect(await screen.findByText(/The vault is locked, so values/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show API_KEY" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Unlock" }));
    expect(await screen.findByRole("button", { name: "Show API_KEY" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("without a folder, names can still be written down", async () => {
    env(null);
    expect(await screen.findByText(/Link its folder/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Import names" })).toBeNull();
  });
});
