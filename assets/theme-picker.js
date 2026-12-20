/* Visitor-controlled colour palette, stored only in this browser. */
(() => {
  "use strict";
  const picker = document.getElementById("themePicker");
  if (!picker) return;
  const root = document.documentElement;
  const key = "sudipta-portfolio-palette";
  const palettes = {
    amber: { label: "Amber", background: "#171613" },
    ocean: { label: "Ocean blue", background: "#111923" },
    emerald: { label: "Emerald", background: "#111c17" },
    violet: { label: "Violet", background: "#191524" },
    white: { label: "White", background: "#ffffff" }
  };
  const summary = picker.querySelector("summary");
  const choices = [...picker.querySelectorAll("[data-theme-choice]")];
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const allowed = name => Object.prototype.hasOwnProperty.call(palettes, name);

  function apply(name, persist = false) {
    if (!allowed(name)) name = "amber";
    root.dataset.theme = name;
    if (themeMeta) themeMeta.content = palettes[name].background;
    choices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.themeChoice === name)));
    summary.setAttribute("aria-label", "Choose colour theme: " + palettes[name].label);
    if (persist) {
      try { localStorage.setItem(key, name); } catch (_) {}
    }
  }

  choices.forEach(button => button.addEventListener("click", () => {
    apply(button.dataset.themeChoice, true);
    picker.open = false;
    summary.focus();
  }));
  document.addEventListener("pointerdown", event => {
    if (picker.open && !picker.contains(event.target)) picker.open = false;
  }, { passive: true });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && picker.open) {
      picker.open = false;
      summary.focus();
    }
  });
  window.addEventListener("storage", event => {
    if (event.key === key) apply(event.newValue || "amber");
  });
  apply(root.dataset.theme || "amber");
  picker.hidden = false;
})();
