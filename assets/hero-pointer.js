/* The native cursor is unchanged. Only paint one local accent per frame. */
(() => {
  "use strict";
  const hero = document.querySelector(".hero");
  if (!hero || !window.matchMedia || !window.PointerEvent) return;

  const enabled = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
  let frame = 0;
  let nextX = 0, nextY = 0;

  function hide() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    hero.removeAttribute("data-pointer-active");
  }

  function move(event) {
    if (!enabled.matches || event.pointerType !== "mouse" ||
        event.buttons !== 0 || event.target.closest("a, button, input, select, textarea, summary, [contenteditable], [role=button]")) {
      hide();
      return;
    }
    const bounds = hero.getBoundingClientRect();
    nextX = event.clientX - bounds.left;
    nextY = event.clientY - bounds.top;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!enabled.matches) return;
      hero.style.setProperty("--pointer-x", nextX + "px");
      hero.style.setProperty("--pointer-y", nextY + "px");
      hero.setAttribute("data-pointer-active", "");
    });
  }

  hero.addEventListener("pointermove", move, { passive: true });
  hero.addEventListener("pointerleave", hide, { passive: true });
  hero.addEventListener("pointercancel", hide, { passive: true });
  hero.addEventListener("pointerdown", hide, { passive: true });
  window.addEventListener("scroll", hide, { passive: true });
  window.addEventListener("resize", hide, { passive: true });
  window.addEventListener("blur", hide);
  document.addEventListener("visibilitychange", hide);
  document.addEventListener("keydown", hide);
  if (enabled.addEventListener) enabled.addEventListener("change", hide);
  else if (enabled.addListener) enabled.addListener(hide);
})();
