// Typed IPC for the developer workspace (P5e). Only the main window may call these.
import { call } from "./transport";
import type { ProjectSetup, SetupTool, StepInput, Suggestions, ToolCheck, ToolChoice } from "./types";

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
};
