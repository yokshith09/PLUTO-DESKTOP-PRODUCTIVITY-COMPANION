// Browser/test stand-in for the developer workspace commands (mirrors crates/pluto-core/src/workspace).
import type { ProjectSetup, SetupStep, SetupTool, StepInput, Suggestions, ToolCheck, ToolChoice } from "./types";
import { makeVault } from "./mockVault";

type Fail = (code: "VALIDATION" | "NOT_FOUND" | "CONFLICT", message: string) => never;
type Args = Record<string, unknown>;

const TOOLS: ToolChoice[] = [
  ["node", "Node.js"], ["npm", "npm"], ["pnpm", "pnpm"], ["yarn", "Yarn"], ["bun", "Bun"], ["deno", "Deno"], ["python", "Python"], ["uv", "uv"], ["poetry", "Poetry"],
  ["git", "Git"], ["rustc", "Rust"], ["cargo", "Cargo"], ["go", "Go"], ["java", "Java"], ["dotnet", ".NET"], ["php", "PHP"], ["ruby", "Ruby"], ["docker", "Docker"],
].map(([tool, label]) => ({ tool: tool as string, label: label as string }));

/** What the made-up computer has. */
const FOUND: Record<string, string> = { node: "20.11.0", pnpm: "10.28.0", git: "2.43.0", rustc: "1.97.0", cargo: "1.97.0" };

export function makeWorkspace(fail: Fail, id: () => string) {
  const steps: (SetupStep & { project: string })[] = [];
  const tools: (SetupTool & { project: string })[] = [];
  const setupOf = (project: string): ProjectSetup => ({
    steps: steps.filter((s) => s.project === project).map((s) => ({ id: s.id, text: s.text, command: s.command, done: s.done })),
    tools: TOOLS.flatMap((t) => tools.filter((x) => x.project === project && x.tool === t.tool)).map((t) => ({ tool: t.tool, want: t.want })),
  });
  const step = (sid: unknown) => steps.find((s) => s.id === sid) ?? fail("NOT_FOUND", "That step is no longer there.");
  const clean = (s: StepInput): StepInput => {
    if (!s.text.trim()) fail("VALIDATION", "Say what the step is.");
    return { text: s.text.trim(), command: s.command?.trim() || null };
  };
  const suggestions: Suggestions = {
    files: ["package.json", "rust-toolchain.toml", "Cargo.toml"],
    steps: [{ text: "Install the packages", command: "pnpm install" }, { text: "Start it", command: "pnpm run dev" }, { text: "Run the tests", command: "pnpm run test" }],
    tools: [{ tool: "node", want: ">=22" }, { tool: "pnpm", want: "^10.28.0" }, { tool: "rustc", want: ">=1.97.0" }, { tool: "docker", want: "" }],
  };

  const vault = makeVault(fail, id);
  const handlers: Record<string, (a: Args) => unknown> = {
    ...vault.handlers,
    setup_get: (a) => setupOf(String(a.project)),
    setup_add: (a) => {
      const project = String(a.project);
      for (const s of (a.steps as StepInput[]).map(clean)) {
        if (!steps.some((x) => x.project === project && x.text === s.text && x.command === s.command)) steps.push({ ...s, id: id(), done: false, project });
      }
      for (const t of a.tools as SetupTool[]) {
        const had = tools.find((x) => x.project === project && x.tool === t.tool);
        if (had) had.want = t.want; else tools.push({ ...t, project });
      }
      return setupOf(project);
    },
    setup_step_update: (a) => { Object.assign(step(a.id), clean(a.step as StepInput)); return null; },
    setup_step_done: (a) => { step(a.id).done = Boolean(a.done); return null; },
    setup_step_move: (a) => {
      const s = step(a.id);
      const mine = steps.filter((x) => x.project === s.project);
      const other = mine[mine.indexOf(s) + (a.up ? -1 : 1)];
      if (other) { const i = steps.indexOf(s); const j = steps.indexOf(other); steps[i] = other; steps[j] = s; }
      return null;
    },
    setup_step_delete: (a) => { const i = steps.findIndex((s) => s.id === a.id); if (i >= 0) steps.splice(i, 1); return null; },
    setup_tool_remove: (a) => { const i = tools.findIndex((t) => t.project === a.project && t.tool === a.tool); if (i >= 0) tools.splice(i, 1); return null; },
    setup_tool_choices: () => TOOLS,
    setup_suggest: () => suggestions,
    setup_check: (a): ToolCheck[] => setupOf(String(a.project)).tools.map((t) => {
      const found = FOUND[t.tool] ?? null;
      const major = (v: string) => Number(/\d+/.exec(v)?.[0] ?? 0);
      return { tool: t.tool, label: TOOLS.find((x) => x.tool === t.tool)?.label ?? t.tool, want: t.want, found, state: !found ? "missing" : major(found) >= major(t.want) ? "ok" : "other" };
    }),
    setup_project_rename: (a) => { vault.rename(a.from, String(a.to)); for (const x of [...steps, ...tools]) if (x.project === a.from) x.project = String(a.to); return null; },
    setup_project_forget: (a) => {
      for (const list of [steps, tools] as { project: string }[][]) for (let i = list.length - 1; i >= 0; i--) if (list[i]?.project === a.project) list.splice(i, 1);
      return null;
    },
  };
  return { handlers, clear: () => { steps.length = 0; tools.length = 0; vault.clear(); } };
}
