// A gallery walk. On wide screens the section holds still and the six paintings travel past as you scroll;
// on smaller screens (and with reduced motion) it is a swipeable row.
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { pantheon } from "../content.js";
import { Words, useMediaQuery } from "../lib/motion.jsx";
import { scrollToTarget } from "../lib/smoothScroll.js";

function Figure({ figure }) {
  const [picked, setPicked] = useState(false);
  const tilt = (e) => {
    if (e.pointerType !== "mouse") return;
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--rx", `${((0.5 - (e.clientY - box.top) / box.height) * 7).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(((e.clientX - box.left) / box.width - 0.5) * 9).toFixed(2)}deg`);
    el.style.setProperty("--lx", `${(((e.clientX - box.left) / box.width) * 100).toFixed(1)}%`);
  };
  const rest = (e) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };
  return (
    <li className={`god god-${figure.id}`} style={{ "--ground": figure.ground }}>
      <span className="god-greek" aria-hidden="true" lang="grc">{figure.greek}</span>
      <button type="button" className={`god-art ${picked ? "is-picked" : ""}`} aria-pressed={picked} aria-label={`${figure.name}: show what this figure stands for`}
        onClick={() => setPicked((v) => !v)} onPointerMove={tilt} onPointerLeave={rest}>
        <span className="god-frame">
          <img src={`/art/pantheon/${figure.id}.webp`} width="508" height="508" loading="lazy" decoding="async"
            alt={`Black-figure vase painting of ${figure.name} with traditional attributes`} />
          <span className="god-light" aria-hidden="true" />
        </span>
        <span className="god-inscription" aria-hidden="true">{figure.line}</span>
      </button>
      <div className="god-plaque">
        <h3>{figure.name}</h3>
        <p className="god-epithet">{figure.epithet}</p>
        <ul className="god-virtues">{figure.virtues.map((v) => <li key={v}>{v}</li>)}</ul>
        <p className="sr-only">{figure.line}</p>
      </div>
    </li>
  );
}

export default function Pantheon() {
  const section = useRef(null);
  const track = useRef(null);
  const viewport = useRef(null);
  const reduce = useReducedMotion();
  const wide = useMediaQuery("(min-width: 960px) and (min-height: 600px)");
  const pinned = wide && !reduce;
  const [travel, setTravel] = useState(0);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!pinned) {
      setTravel(0);
      return undefined;
    }
    const measure = () => setTravel(Math.max(0, track.current.scrollWidth - viewport.current.clientWidth));
    const observer = new ResizeObserver(measure);
    observer.observe(track.current);
    observer.observe(viewport.current);
    measure();
    return () => observer.disconnect();
  }, [pinned]);

  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, (v) => -v * travel);
  useMotionValueEvent(scrollYProgress, "change", (v) => setIndex(Math.min(pantheon.length - 1, Math.floor(v * pantheon.length * 0.999))));

  // keyboard users: bring the focused painting into view by scrolling the page to its station
  const onFocus = (event) => {
    if (!pinned || !travel || !event.target.matches(":focus-visible")) return;
    viewport.current.scrollLeft = 0;
    const item = event.target.closest(".god");
    const wanted = Math.max(0, Math.min(travel, item.offsetLeft - (viewport.current.clientWidth - item.offsetWidth) / 2));
    const top = section.current.getBoundingClientRect().top + window.scrollY;
    scrollToTarget(top + (wanted / travel) * (section.current.offsetHeight - window.innerHeight));
  };

  return (
    <section id="pantheon" ref={section} className={`pantheon ${pinned ? "is-pinned" : ""}`} tabIndex={-1} aria-labelledby="pantheon-title"
      style={pinned ? { height: `calc(100vh + ${travel}px)`, "--wash": pantheon[index].ground } : { "--wash": pantheon[0].ground }}>
      <div className="pantheon-pin">
        <div className="pantheon-viewport" ref={viewport}>
          <motion.div className="pantheon-track" ref={track} style={{ x: pinned ? x : 0 }}>
            <header className="pantheon-intro">
              <Words className="display" id="pantheon-title" text="The Pantheon of Inspiration" />
              <p>Six figures from Greek myth, and the qualities I try to bring to my work.</p>
              <p className="pantheon-hint">{pinned ? "Keep scrolling to walk the gallery." : "Swipe to walk the gallery."} Select a painting to read its inscription.</p>
            </header>
            <ul className="pantheon-list" onFocus={onFocus}>
              {pantheon.map((figure) => <Figure key={figure.id} figure={figure} />)}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
