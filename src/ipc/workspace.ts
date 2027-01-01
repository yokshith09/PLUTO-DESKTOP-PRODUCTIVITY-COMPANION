// Typed IPC for the developer workspace (P5e). Only the main window may call these.
import { call } from "./transport";
import type { Credential, CredentialInput, EnvFile, EnvPlan, ExamplePlan, ProjectSetup, SetupTool, StepInput, Suggestions, ToolCheck, ToolChoice, VaultStatus } from "./types";

/** What an import did: values put in the vault, and names whose value there was kept. */
export interface EnvImported { stored: string[]; kept: string[] }

export const workspaceIpc = {
  /** A project's setup steps and required software (FR-14). */
  setupGet: (project: string) => call<ProjectSetup>("setup_get", { project }),
  setupAdd: (project: string, steps: StepInput[], tools: SetupTool[]) => call<ProjectSetup>("setup_add", { project, steps, tools }),
  setupStepUpdate: (id: string, step: StepInput) => call<null>("setup_step_update", { id, step }),
  setupStepDone: (id: string, done: boolean) => call<null>("setup_step_done", { id, done }),
  setupStepMove: (id: string, up: boolean) => call<null>("setup_step_move", { id, up }),
  setupStepDelete: (id: string) => call<null>("setup_step_delete", { id }),
  setupToolRemove: (project: string, tool: string) => call<null>("setup_tool_remove", { project, tool }),
  setupToolChoices: () => call<ToolChoice[]>("setup_tool_choices"),
  /** Read from the project's own files; `null` when its folder isn't linked or isn't there. */
  setupSuggest: (project: string) => call<Suggestions | null>("setup_suggest", { project }),
  /** Looks for the project's software on this computer and asks each its version. */
  setupCheck: (project: string) => call<ToolCheck[]>("setup_check", { project }),
  setupProjectRename: (from: string, to: string) => call<null>("setup_project_rename", { from, to }),
  setupProjectForget: (project: string) => call<null>("setup_project_forget", { project }),

  /** The vault (FR-13). Passwords go in; a value comes out only through `vaultReveal`. */
  vaultStatus: () => call<VaultStatus>("vault_status"),
  vaultLockMinutes: (minutes: number) => call<VaultStatus>("vault_lock_minutes", { minutes }),
  vaultCreate: (password: string | null) => call<null>("vault_create", { password }),
  vaultUnlock: (password: string | null) => call<null>("vault_unlock", { password }),
  vaultLock: () => call<null>("vault_lock"),
  /** Set, change or (`next: null`) remove the vault password. */
  vaultPassword: (current: string | null, next: string | null) => call<null>("vault_password", { current, new: next }),
  vaultRestore: () => call<null>("vault_restore"),
  /** Throws every value away. `confirm` must be "ERASE". */
  vaultErase: (confirm: string) => call<null>("vault_erase", { confirm }),
  /** The value, for "Show". Keep it in the component that shows it and nowhere else. */
  vaultReveal: (id: string) => call<string>("vault_reveal", { id }),
  /** From the vault straight to the clipboard; the page doesn't get the value. */
  vaultCopy: (id: string) => call<null>("vault_copy", { id }),
  /** Names, projects and dates of everything; never a value. */
  credentialList: () => call<Credential[]>("credential_list"),
  credentialSave: (input: CredentialInput, value: string | null) => call<string>("credential_save", { input, value }),
  credentialDelete: (id: string) => call<null>("credential_delete", { id }),

  /** Environment files (FR-118). `null`: the project has no folder, or it isn't there. */
  envScan: (project: string) => call<EnvFile[] | null>("env_scan", { project }),
  envImport: (project: string, names: string[], values: boolean) => call<EnvImported>("env_import", { project, names, values }),
  envExample: (project: string, write: boolean) => call<ExamplePlan>("env_example", { project, write }),
  envPlan: (project: string) => call<EnvPlan>("env_plan", { project }),
  /** Writes what `shown` said and nothing else. `sure`: Git may pick the file up and they said yes. */
  envWrite: (project: string, shown: EnvPlan, sure: boolean) => call<null>("env_write", { project, shown, sure }),
};
