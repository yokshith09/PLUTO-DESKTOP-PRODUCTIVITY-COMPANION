import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "src-tauri", "crates", "target", "node_modules", "spikes", "src/ipc/generated", "desktop-pet-docs/docs/learning", "server/dist", "website/hero-3d.js", ".claude/worktrees"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // Node-run tooling (not shipped): allow the Node globals it uses.
    files: ["scripts/**/*.mjs", "e2e/**/*.mjs", "server/build.mjs"],
    languageOptions: { globals: { console: "readonly", process: "readonly", setTimeout: "readonly", fetch: "readonly" } },
  },
  {
    // The admin dashboard's script runs in the owner's browser.
    files: ["admin/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { document: "readonly", window: "readonly", fetch: "readonly", location: "readonly", URLSearchParams: "readonly", URL: "readonly", Blob: "readonly" },
    },
  },
  {
    // The website's one script runs in the visitor's browser.
    files: ["website/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        document: "readonly", window: "readonly", navigator: "readonly", localStorage: "readonly", matchMedia: "readonly",
        requestAnimationFrame: "readonly", performance: "readonly", setTimeout: "readonly", clearTimeout: "readonly",
        setInterval: "readonly", clearInterval: "readonly", fetch: "readonly", Image: "readonly", IntersectionObserver: "readonly",
        console: "readonly", addEventListener: "readonly", innerHeight: "readonly", innerWidth: "readonly", scrollY: "readonly",
      },
    },
  },
  {
    // The website's 3D hero source (bundled into website/hero-3d.js by `pnpm site:3d`), a browser module.
    files: ["scripts/site-3d/**/*.js"],
    languageOptions: {
      sourceType: "module",
      globals: {
        document: "readonly", window: "readonly", performance: "readonly", requestAnimationFrame: "readonly", console: "readonly",
        addEventListener: "readonly", innerHeight: "readonly", innerWidth: "readonly", scrollY: "readonly", devicePixelRatio: "readonly",
        MutationObserver: "readonly", IntersectionObserver: "readonly", Image: "readonly", getComputedStyle: "readonly", matchMedia: "readonly",
      },
    },
  },
);
