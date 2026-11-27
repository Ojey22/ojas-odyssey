// Lenis smooth scrolling with a frame loop that only runs while the page is actually moving.
import Lenis from "lenis";

let lenis = null;
let frame = 0;

function loop(time) {
  if (!lenis) return;
  lenis.raf(time);
  if (lenis.isScrolling) frame = requestAnimationFrame(loop);
  else frame = 0;
}

function wake() {
  if (!lenis || frame) return;
  // reset Lenis' clock so the first frame after a pause does not jump
  lenis.time = performance.now();
  frame = requestAnimationFrame(loop);
}

export function startSmoothScroll() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (reduce || !fine) return () => {}; // touch devices keep their native momentum

  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 });
  const off = lenis.on("virtual-scroll", wake);
  return () => {
    off?.();
    cancelAnimationFrame(frame);
    frame = 0;
    lenis?.destroy();
    lenis = null;
  };
}

export function scrollToTarget(target, offset = 0) {
  const top = typeof target === "number" ? target : target.getBoundingClientRect().top + window.scrollY + offset;
  if (lenis) {
    lenis.scrollTo(top, { duration: 1.4 });
    wake();
  } else {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }
}

export const pauseScroll = () => lenis?.stop();
export const resumeScroll = () => lenis?.start();

/** Click handler for in-page links: glides there and moves keyboard focus with it. */
export function handleAnchor(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const link = event.target.closest?.('a[href^="#"]');
  if (!link) return;
  const id = link.getAttribute("href").slice(1);
  const el = id && document.getElementById(id);
  if (!el) return;
  event.preventDefault();
  scrollToTarget(el);
  el.focus({ preventScroll: true });
  history.replaceState(null, "", `#${id}`);
}
