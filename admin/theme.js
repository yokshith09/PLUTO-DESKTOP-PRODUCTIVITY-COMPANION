// Light, dark, or the same as the computer. Runs before the page is drawn, so it never flashes the
// wrong one. The choice stays in this browser.
(() => {
  "use strict";
  const KEY = "pluto-admin-theme";
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  let choice = "auto";
  try { choice = window.localStorage.getItem(KEY) || "auto"; } catch { /* storage is blocked: same as the computer */ }
  if (!["auto", "light", "dark"].includes(choice)) choice = "auto";
  const apply = () => { document.documentElement.dataset.theme = choice === "auto" ? (dark.matches ? "dark" : "light") : choice; };
  apply();
  dark.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("theme");
    select.value = choice;
    select.addEventListener("change", () => {
      choice = select.value;
      try { window.localStorage.setItem(KEY, choice); } catch { /* not remembered, still applied */ }
      apply();
    });
  });
})();
