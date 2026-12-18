/* Native CSS motion with a real pause control; duplicate text is inaccessible. */
(() => {
  "use strict";
  const strip = document.querySelector(".toolkit-strip");
  if (!strip || !window.matchMedia) return;
  const track = strip.querySelector(".toolkit-track");
  const original = strip.querySelector(".toolkit-items");
  const control = strip.querySelector(".toolkit-control");
  if (!track || !original || !control) return;

  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  let pausedByUser = false;
  let visible = true;
  let duplicate;
  function render() {
    if (!motion.matches) {
      strip.removeAttribute("data-marquee-active");
      control.hidden = true;
      if (duplicate) duplicate.hidden = true;
      return;
    }
    if (!duplicate) {
      duplicate = original.cloneNode(true);
      duplicate.setAttribute("aria-hidden", "true");
      duplicate.setAttribute("inert", "");
      track.appendChild(duplicate);
    }
    duplicate.hidden = false;
    strip.setAttribute("data-marquee-active", "");
    strip.toggleAttribute("data-marquee-paused", pausedByUser);
    strip.toggleAttribute("data-marquee-offscreen", !visible || document.hidden);
    control.hidden = false;
    control.textContent = pausedByUser ? "Resume" : "Pause";
    control.setAttribute("aria-label", pausedByUser ? "Resume toolkit animation" : "Pause toolkit animation");
  }
  control.addEventListener("click", () => { pausedByUser = !pausedByUser; render(); });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      render();
    });
    observer.observe(strip);
  }
  document.addEventListener("visibilitychange", render);
  if (motion.addEventListener) motion.addEventListener("change", render);
  else if (motion.addListener) motion.addListener(render);
  render();
})();
