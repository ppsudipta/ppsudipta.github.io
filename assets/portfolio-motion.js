/* Motions are finite, local and decorative. No dependency or scroll polling. */
(() => {
  "use strict";
  if (!window.matchMedia) return;
  const preference = matchMedia("(prefers-reduced-motion: no-preference)");
  const track = document.querySelector(".workflow-track");
  const panel = document.querySelector(".wb-panel");
  const headers = [...document.querySelectorAll("main > .section > .section-head")];
  const seen = new WeakSet();
  let observer;
  let panelAnimation;

  function stop() {
    if (observer) observer.disconnect();
    observer = undefined;
    if (panelAnimation) panelAnimation.cancel();
    panelAnimation = undefined;
    if (track) track.classList.remove("motion-trace");
    headers.forEach(header => header.classList.remove("motion-section-enter"));
  }

  function start() {
    if (!preference.matches || !("IntersectionObserver" in window)) return;
    if (observer) observer.disconnect();
    observer = new IntersectionObserver((entries, source) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !preference.matches || seen.has(entry.target)) continue;
        seen.add(entry.target);
        if (entry.target === track) track.classList.add("motion-trace");
        else entry.target.classList.add("motion-section-enter");
        // A section animates at most once per page load, not on every scroll.
        source.unobserve(entry.target);
      }
    }, { threshold: 0.15 });
    if (track && !seen.has(track)) observer.observe(track);
    headers.filter(header => !seen.has(header)).forEach(header => observer.observe(header));
  }

  if (track && panel && typeof panel.animate === "function") {
    track.addEventListener("click", event => {
      if (!preference.matches || !event.target.closest(".stage")) return;
      if (panelAnimation) panelAnimation.cancel();
      // Existing stage handlers update the command content before this bubbles.
      panelAnimation = panel.animate(
        [{ opacity: .72, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 230, easing: "cubic-bezier(.2,.75,.25,1)" }
      );
    });
  }

  if (preference.addEventListener) preference.addEventListener("change", () => {
    // Turning reduced motion on immediately cancels in-flight JS animations.
    if (!preference.matches) stop();
    else start();
  });
  else if (preference.addListener) preference.addListener(() => { if (!preference.matches) stop(); else start(); });
  start();
})();
