// Browser/test stand-in for the vault, credentials and .env commands (mirrors
// crates/pluto-core/src/{vault,workspace}). Nothing is encrypted here: it is a made-up computer.
import type { Credential, CredentialInput, EnvFile, EnvPlan, ExamplePlan, VaultState, VaultStatus } from "./types";

type Fail = (code: "VALIDATION" | "NOT_FOUND" | "CONFLICT", message: string) => never;
type Args = Record<string, unknown>;
type Row = Omit<Credential, "stored" | "in_env" | "due">;

const WEEK = 7 * 86_400_000;
const isName = (n: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(n);
const text = (v: unknown) => (typeof v === "string" && v ? v : null);

/** What the made-up project folder holds. */
const ENV_FILE: [string, string][] = [["DATABASE_URL", "postgres://localhost/shop"], ["STRIPE_KEY", "sk_test_made_up"], ["DEBUG", "1"]];
const EXAMPLE_FILE = ["DATABASE_URL", "STRIPE_KEY", "MAIL_TOKEN"];

export function makeVault(fail: Fail, id: () => string) {
  const rows: Row[] = [];
  const values = new Map<string, string>();
  let state: VaultState = "none";
  let password: string | null = null;
  let minutes = 15;
  let env = new Map(ENV_FILE);
  const example = new Set(EXAMPLE_FILE);

  const due = (d: string | null) => d !== null && new Date(`${d}T00:00:00`).getTime() - Date.now() <= WEEK;
  const list = (): Credential[] => rows
    .map((r) => ({ ...r, stored: values.has(r.id), in_env: r.project !== "" && isName(r.name), due: due(r.rotate_by) }))
    .sort((a, b) => a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
  const status = (): VaultStatus => ({ state, has_password: password !== null, backup: state !== "none", key_store: true, lock_minutes: minutes });
  const row = (rid: unknown) => rows.find((r) => r.id === rid) ?? fail("NOT_FOUND", "That credential no longer exists.");
  const open = () => { if (state !== "open") fail("CONFLICT", "The vault is locked. Unlock it first."); };
  const long = (p: string | null) => { if (p !== null && p.length < 8) fail("VALIDATION", "Use at least 8 characters."); return p; };
  const value = (rid: unknown) => { open(); return values.get(String(rid)) ?? fail("NOT_FOUND", "There is no value stored for this one."); };
  const free = (project: string, name: string, self?: string | null) => {
    if (rows.some((r) => r.project === project && r.name === name && r.id !== self)) fail("CONFLICT", "There is already one with that name here.");
  };
  const mine = (project: unknown) => list().filter((c) => c.project === project && c.in_env);
  const plan = (project: unknown): EnvPlan => {
    if (mine(project).some((c) => c.stored)) open();
    const have = mine(project).filter((c) => c.stored).map((c) => [c.name, values.get(c.id) as string] as const);
    const names = mine(project).map((c) => c.name);
    return {
      path: "E:\\code\\shop\\.env", exists: env.size > 0, git: "ignored",
      adds: have.filter(([n]) => !env.has(n)).map(([n]) => n),
      changes: have.filter(([n, v]) => env.has(n) && env.get(n) !== v).map(([n]) => n),
      same: have.filter(([n, v]) => env.get(n) === v).map(([n]) => n),
      missing: mine(project).filter((c) => !c.stored).map((c) => c.name),
      others: [...env.keys()].filter((n) => !names.includes(n)),
      unusual: [],
    };
  };

  const handlers: Record<string, (a: Args) => unknown> = {
    vault_status: () => status(),
    vault_lock_minutes: (a) => { minutes = Number(a.minutes); return status(); },
    vault_create: (a) => { if (state !== "none") fail("CONFLICT", "There is already a vault."); password = long(text(a.password)); state = "open"; return null; },
    vault_unlock: (a) => {
      if (password !== null && a.password !== password) fail("VALIDATION", "That is not the vault's password.");
      state = "open";
      return null;
    },
    vault_lock: () => {
      if (state === "open") { state = "locked"; window.dispatchEvent(new CustomEvent("pluto-command", { detail: "vault-locked" })); }
      return null;
    },
    vault_password: (a) => {
      open();
      if (password !== null && a.current !== password) fail("VALIDATION", "That is not the vault's password.");
      password = long(text(a.new));
      return null;
    },
    vault_restore: () => { state = "locked"; return null; },
    vault_erase: (a) => { if (a.confirm !== "ERASE") fail("VALIDATION", "Type ERASE to confirm."); values.clear(); password = null; state = "none"; for (const r of rows) r.changed_at = null; return null; },
    vault_reveal: (a) => value(a.id),
    vault_copy: (a) => { value(a.id); return null; },
    credential_list: () => list(),
    credential_save: (a) => {
      const input = a.input as CredentialInput;
      const secret = text(a.value);
      if (secret) open();
      const name = input.name.trim();
      const project = input.project.trim();
      if (!name) fail("VALIDATION", "Give it a name.");
      free(project, name, input.id);
      const rotate_by = input.rotate_by || null;
      let r = input.id ? row(input.id) : null;
      const picked = !r || r.rotate_by !== rotate_by;
      if (r) Object.assign(r, { name, project, rotate_by });
      else { r = { id: id(), name, project, rotate_by, changed_at: null }; rows.push(r); }
      if (secret) { values.set(r.id, secret); r.changed_at = Date.now(); if (!picked && due(r.rotate_by)) r.rotate_by = null; }
      return r.id;
    },
    credential_delete: (a) => { const r = row(a.id); if (values.has(r.id)) { open(); values.delete(r.id); } rows.splice(rows.indexOf(r), 1); return null; },
    env_scan: (): EnvFile[] => [
      { file: ".env", names: [...env].map(([name, v]) => ({ name, has_value: v !== "" })) },
      { file: ".env.example", names: [...example].map((name) => ({ name, has_value: false })) },
    ].filter((f) => f.names.length > 0),
    env_import: (a) => {
      if (a.values) open();
      const done = { stored: [] as string[], kept: [] as string[] };
      for (const name of a.names as string[]) {
        if (!isName(name)) fail("VALIDATION", "That is not a variable name.");
        let r = rows.find((x) => x.project === a.project && x.name === name);
        if (!r) { r = { id: id(), project: String(a.project), name, rotate_by: null, changed_at: null }; rows.push(r); }
        const v = a.values ? env.get(name) : undefined;
        if (!v) continue;
        if (values.has(r.id)) done.kept.push(name);
        else { values.set(r.id, v); r.changed_at = Date.now(); done.stored.push(name); }
      }
      return done;
    },
    env_example: (a): ExamplePlan => {
      const adds = mine(a.project).map((c) => c.name).filter((n) => !example.has(n));
      const found = { path: "E:\\code\\shop\\.env.example", exists: example.size > 0, adds };
      if (a.write) for (const n of adds) example.add(n);
      return found;
    },
    env_plan: (a) => plan(a.project),
    env_write: (a) => {
      const now = plan(a.project);
      if (JSON.stringify(now) !== JSON.stringify({ ...(a.shown as EnvPlan), git: now.git })) fail("CONFLICT", "Something changed since you looked. Check the list and try again.");
      for (const c of mine(a.project)) if (c.stored) env.set(c.name, values.get(c.id) as string);
      return null;
    },
  };
  return {
    handlers,
    rename: (from: unknown, to: string) => { for (const r of rows) if (r.project === from) { free(to, r.name); r.project = to; } },
    /** "Delete all data" takes the vault too. */
    clear: () => { rows.length = 0; values.clear(); password = null; state = "none"; minutes = 15; env = new Map(ENV_FILE); },
  };
}
