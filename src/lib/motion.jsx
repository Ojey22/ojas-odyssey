// Shared motion language: one easing curve, a few durations, and the hooks that keep animation cheap.
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export const EASE = [0.16, 1, 0.3, 1]; // long, settling "unveiling" ease
export const DUR = { quick: 0.35, base: 0.7, slow: 1.2, scene: 1.9 };

export function useMediaQuery(query) {
  const [match, setMatch] = useState(() => (typeof window === "undefined" ? false : window.matchMedia(query).matches));
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatch(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return match;
}

/**
 * Marks an element with data-live while it is on screen. CSS keyframes only run under [data-live],
 * and canvases use the boolean to stop their frame loop.
 */
export function useLive(rootMargin = "80px") {
  const ref = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([entry]) => setLive(entry.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return [ref, live];
}

/** Heading whose words rise out of a mask, once. The full sentence stays readable to screen readers. */
export function Words({ as = "h2", text, className, delay = 0, stagger = 0.07, id }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  if (reduce) {
    const Plain = as;
    return <Plain className={className} id={id}>{text}</Plain>;
  }
  return (
    <Tag className={className} id={id} aria-label={text} initial="hidden" whileInView="shown" viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ staggerChildren: stagger, delayChildren: delay }}>
      {text.split(" ").map((word, i) => (
        <span className="word-mask" key={i} aria-hidden="true">
          <motion.span className="word" variants={{ hidden: { y: "108%" }, shown: { y: "0%" } }} transition={{ duration: DUR.slow, ease: EASE }}>
            {word}
          </motion.span>
          {" "}
        </span>
      ))}
    </Tag>
  );
}
