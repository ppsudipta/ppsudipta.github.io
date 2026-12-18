/* A finite, interactive tool tour; no moving text or real deployment status. */
(() => {
  "use strict";
  const root = document.querySelector(".toolkit-focus");
  if (!root || !window.matchMedia) return;
  const body = root.querySelector(".toolkit-body");
  const nodes = [...root.querySelectorAll(".toolkit-node")];
  const grid = root.querySelector(".toolkit-nodes");
  const control = root.querySelector(".toolkit-control");
  const current = root.querySelector("#toolkit-current");
  const summary = root.querySelector("#toolkit-summary");
  const link = root.querySelector("#toolkit-link");
  const detail = root.querySelector(".toolkit-detail");
  if (!body || !grid || !nodes.length || !control || !current || !summary || !link || !detail) return;

  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  let active = 0, timer = 0, visible = false, hovered = false, focused = false;
  let paused = false, completed = false, detailAnimation;
  const delay = 2800;

  function position(snap = false) {
    if (snap) grid.setAttribute("data-focus-snap", "");
    const node = nodes[active];
    grid.style.setProperty("--focus-x", node.offsetLeft + "px");
    grid.style.setProperty("--focus-y", node.offsetTop + "px");
    grid.style.setProperty("--focus-w", node.offsetWidth + "px");
    grid.style.setProperty("--focus-h", node.offsetHeight + "px");
    root.setAttribute("data-focus-ready", "");
    if (snap) {
      grid.querySelector(".toolkit-spotlight").getBoundingClientRect();
      grid.removeAttribute("data-focus-snap");
    }
  }

  function select(index, animate) {
    active = index;
    nodes.forEach((node, i) => node.setAttribute("aria-pressed", String(i === active)));
    const node = nodes[active];
    current.textContent = node.querySelector("span").textContent;
    summary.textContent = node.dataset.summary;
    link.textContent = node.dataset.link + " →";
    link.href = node.dataset.target;
    position(!animate);
    if (detailAnimation) detailAnimation.cancel();
    if (animate && motion.matches && typeof detail.animate === "function") {
      detailAnimation = detail.animate(
        [{ opacity: .65, transform: "translateY(3px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 280, easing: "ease-out" }
      );
    }
  }

  function stopTimer() { clearTimeout(timer); timer = 0; }
  function updateControl() {
    control.hidden = !motion.matches;
    control.textContent = completed ? "Replay tour" : paused ? "Resume tour" : "Pause tour";
  }
  function schedule() {
    stopTimer();
    updateControl();
    if (!motion.matches || !visible || hovered || focused || document.hidden || paused || completed) return;
    timer = setTimeout(() => {
      if (active + 1 >= nodes.length) {
        completed = true;
        schedule();
        return;
      }
      select(active + 1, true);
      schedule();
    }, delay);
  }

  nodes.forEach((node, index) => {
    node.disabled = false;
    node.addEventListener("click", () => {
      paused = true; completed = false;
      select(index, true);
      schedule();
    });
  });
  control.addEventListener("click", () => {
    if (completed || (paused && active === nodes.length - 1)) {
      completed = false; paused = false; select(0, true);
    } else paused = !paused;
    schedule();
  });

  body.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse") { hovered = true; schedule(); }
  });
  body.addEventListener("pointerleave", () => { hovered = false; schedule(); });
  body.addEventListener("focusin", () => { focused = true; schedule(); });
  body.addEventListener("focusout", event => {
    focused = body.contains(event.relatedTarget);
    schedule();
  });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      schedule();
    }, { threshold: 0.15 });
    observer.observe(root);
  } else {
    // No viewport-aware animation fallback: manual tool selection remains.
    paused = true;
  }
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => position(true));
    observer.observe(grid);
  } else window.addEventListener("resize", () => position(true), { passive: true });

  document.addEventListener("visibilitychange", schedule);
  function preferenceChanged() {
    if (!motion.matches && detailAnimation) detailAnimation.cancel();
    schedule();
  }
  if (motion.addEventListener) motion.addEventListener("change", preferenceChanged);
  else if (motion.addListener) motion.addListener(preferenceChanged);
  select(0, false);
  schedule();
})();
