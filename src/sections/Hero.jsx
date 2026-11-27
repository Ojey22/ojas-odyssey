// The opening painting. Layers move at different depths with the pointer and the scroll; as you leave,
// the whole seascape closes into an arched canvas hung on a limestone wall, which leads into About.
import { useEffect, useLayoutEffect, useRef } from "react";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { profile } from "../content.js";
import { DUR, EASE, useLive, useMediaQuery } from "../lib/motion.jsx";
import SeaCanvas from "./SeaCanvas.jsx";
import Trireme from "../components/Trireme.jsx";

// phones and upright tablets get the centred composition; keep in step with hero.css
const TALL = "(max-width: 759px), (max-width: 1100px) and (orientation: portrait)";

function Layer({ className, depth = 0, pointer, scroll, rise = 0, delay = 0, level = false, children }) {
  const still = useReducedMotion();
  const px = useTransform(pointer.x, (v) => v * depth * -46);
  const py = useTransform(pointer.y, (v) => (level ? 0 : v * depth * -26));
  return (
    <motion.div className={`layer ${className}`} style={scroll} aria-hidden="true">
      <motion.div className="layer-pointer" style={{ x: px, y: py }}>
        <motion.div className="layer-enter" initial={still ? false : { opacity: 0, y: rise }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.scene, delay, ease: EASE }}>
          {children}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** The name is set as large as the design allows, and shrinks only if the loaded typeface runs wider. */
function useFitWidth() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const fit = () => {
      el.style.fontSize = "";
      const widest = Math.max(...[...el.children].map((line) => [...line.children].reduce((sum, letter) => sum + letter.getBoundingClientRect().width, 0)));
      if (widest > el.clientWidth) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * el.clientWidth) / widest}px`;
    };
    fit();
    document.fonts?.ready.then(fit);
    document.fonts?.addEventListener("loadingdone", fit);
    window.addEventListener("resize", fit);
    return () => {
      document.fonts?.removeEventListener("loadingdone", fit);
      window.removeEventListener("resize", fit);
    };
  }, []);
  return ref;
}

function Name({ reduce }) {
  const ref = useFitWidth();
  let index = 0;
  return (
    <h1 ref={ref} className="hero-name" aria-label={profile.name}>
      {[profile.firstName, profile.lastName].map((word) => (
        <span className="hero-name-line" key={word} aria-hidden="true">
          {word.split("").map((letter) => {
            const delay = 0.35 + index++ * 0.055;
            return (
              <motion.span className="hero-letter" key={delay} initial={reduce ? false : { y: "105%" }} animate={{ y: "0%" }} transition={{ duration: DUR.slow, delay, ease: EASE }}>
                {letter}
              </motion.span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

export default function Hero() {
  const section = useRef(null);
  const [liveRef, live] = useLive("0px");
  const reduce = useReducedMotion();
  const tall = useMediaQuery(TALL);
  const phone = useMediaQuery("(max-width: 759px)");
  const fine = useMediaQuery("(hover: hover) and (pointer: fine)");

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const pointer = { x: useSpring(mx, { stiffness: 45, damping: 18 }), y: useSpring(my, { stiffness: 45, damping: 18 }) };

  const { scrollYProgress: p } = useScroll({ target: section, offset: ["start start", "end end"] });
  const still = reduce;
  const t = (input, output) => (still ? [[0, 1], [output[0], output[0]]] : [input, output]);

  // camera push and departures
  const skyScale = useTransform(p, ...t([0, 0.6], [1, 1.08]));
  const farY = useTransform(p, ...t([0, 0.6], ["0%", "-8%"]));
  const farScale = useTransform(p, ...t([0, 0.6], [1, 1.14]));
  const templeScale = useTransform(p, ...t([0, 0.65], [1, 1.5]));
  const shipX = useTransform(p, ...t([0, 0.8], ["0%", "70%"]));
  const nameY = useTransform(p, ...t([0, 0.5], ["0vh", "-24vh"]));
  const nameFade = useTransform(p, ...t([0.22, 0.46], [1, 0]));
  // in the tall composition the colossus sinks as the arch closes, so the whole head stays inside the frame
  const headY = useTransform(p, ...t(tall ? [0.16, 0.8] : [0, 0.6], ["0vh", tall ? "17vh" : "-3vh"]));
  const headScale = useTransform(p, ...t([0, 0.6], [1, 1.06]));
  const floatY = useTransform(p, ...t([0, 0.6], ["0vh", "-34vh"]));
  const cloudL = useTransform(p, ...t([0, 0.6], ["0%", "-30%"]));
  const cloudR = useTransform(p, ...t([0, 0.6], ["0%", "34%"]));
  const copyFade = useTransform(p, ...t([0.03, 0.2], [1, 0]));
  const copyY = useTransform(p, ...t([0, 0.22], [0, -70]));
  const scrimFade = useTransform(p, ...t([0.08, 0.55], [1, tall ? 0.25 : 1]));
  const copyEvents = useTransform(copyFade, (v) => (v < 0.15 ? "hidden" : "visible"));
  const dusk = useTransform(p, ...t([0.05, 0.6], [0, 1]));
  const duskShade = useTransform(dusk, [0, 1], [0, 0.85]);

  // the painting closes into an arch
  const close = useTransform(p, [0.44, 0.88], [0, 1], { clamp: true });
  const eased = useTransform(close, (v) => (still ? 0 : v * v * (3 - 2 * v)));
  const clip = useTransform(eased, (v) => {
    if (v <= 0.001) return "none";
    const [top, right, bottom, left] = phone ? [32, 9, 6, 9] : tall ? [29, 12, 6, 12] : [13, 6, 7, 56];
    const radius = (100 - left - right) / 2;
    return `inset(${top * v}% ${right * v}% ${bottom * v}% ${left * v}% round ${radius * v}vw ${radius * v}vw ${2 * v}px ${2 * v}px)`;
  });
  const wallFade = useTransform(p, [0.6, 0.86], [0, 1]);
  const wallY = useTransform(p, [0.6, 0.9], [50, 0]);

  useMotionValueEvent(p, "change", (v) => {
    const framed = !still && v > 0.47;
    document.documentElement.toggleAttribute("data-hero-framed", framed);
  });
  useEffect(() => () => document.documentElement.removeAttribute("data-hero-framed"), []);

  useEffect(() => {
    if (!live || !fine || reduce) return undefined;
    const move = (e) => {
      mx.set(e.clientX / window.innerWidth - 0.5);
      my.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [live, fine, reduce, mx, my]);

  return (
    <section id="home" ref={section} className={`hero ${reduce ? "is-still" : ""}`} tabIndex={-1} aria-label="Introduction">
      <div className="hero-pin" ref={liveRef} data-live={live || undefined}>
        {!reduce && (
          <motion.div className="hero-wall" style={{ opacity: wallFade, y: wallY }}>
            <p className="hero-wall-title">The Odyssey</p>
            <p className="hero-wall-text">A journey through code, creativity and mythology.</p>
          </motion.div>
        )}

        <motion.div className="hero-stage" style={{ clipPath: clip }}>
          <Layer className="l-sky" depth={0.15} pointer={pointer} scroll={{ scale: skyScale }}>
            <img src="/art/hero/sky.webp" alt="" fetchpriority="high" />
          </Layer>
          <motion.div className="hero-dusk" style={{ opacity: duskShade }} aria-hidden="true" />
          <Layer className="l-far" depth={0.3} pointer={pointer} scroll={{ y: farY, scale: farScale }} rise={40}>
            <img className="drift-slow" src="/art/hero/clouds-far.webp" alt="" />
          </Layer>
          <Layer className="l-isles" depth={0.42} pointer={pointer} scroll={{ scale: farScale }}>
            <img src="/art/hero/islands.webp" alt="" />
          </Layer>
          <Layer className="l-temple" depth={0.55} pointer={pointer} scroll={{ scale: templeScale }} rise={30} delay={0.15}>
            <img src="/art/hero/temple.webp" alt="" />
          </Layer>
          <div className="layer l-sea" aria-hidden="true">
            <SeaCanvas live={live} enabled={!reduce && !tall && fine} dusk={dusk} />
          </div>
          <Layer className="l-ship" depth={0.7} pointer={pointer} scroll={{ x: shipX }} delay={0.4} level>
            <Trireme />
          </Layer>

          <motion.div className="hero-masthead" style={{ y: nameY, opacity: nameFade }}>
            <Name reduce={reduce} />
          </motion.div>

          <Layer className="l-head" depth={0.85} pointer={pointer} scroll={{ y: headY, scale: headScale }} rise={180} delay={0.2}>
            <img className="breathe" src="/art/hero/colossus.webp" alt="" fetchpriority="high" />
          </Layer>
          <Layer className="l-foam" depth={1} pointer={pointer} scroll={tall ? { y: headY } : undefined} delay={0.9}>
            <img className="lap" src="/art/hero/foam.webp" alt="" />
          </Layer>
          <Layer className="l-drum" depth={1.5} pointer={pointer} scroll={{ y: floatY }} rise={90} delay={0.8}>
            <img className="float" src="/art/obj/drum.webp" alt="" />
          </Layer>
          <Layer className="l-wreath" depth={1.9} pointer={pointer} scroll={{ y: floatY }} rise={120} delay={1}>
            <img className="float float-late" src="/art/obj/wreath.webp" alt="" />
          </Layer>
          <Layer className="l-cloud-left" depth={1.2} pointer={pointer} scroll={{ x: cloudL }} delay={0.1}>
            <img className="drift" src="/art/hero/clouds-near.webp" alt="" />
          </Layer>
          <Layer className="l-cloud-right" depth={1.1} pointer={pointer} scroll={{ x: cloudR }} delay={0.1}>
            <img className="drift drift-late" src="/art/hero/clouds-near.webp" alt="" />
          </Layer>
          <motion.div className="hero-scrim" style={{ opacity: scrimFade }} aria-hidden="true" />

          <motion.div className="hero-copy" style={{ opacity: copyFade, y: copyY, visibility: copyEvents }}>
            <motion.div initial={reduce ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.slow, delay: 1.15, ease: EASE }}>
              <p className="hero-headline">{profile.headline}</p>
              <p className="hero-intro">{profile.intro}</p>
              <div className="hero-actions">
                <a className="btn btn-gold" href="#projects">Explore My Work</a>
                <a className="btn" href="#about">Discover My Journey</a>
              </div>
            </motion.div>
          </motion.div>
          <motion.div className="hero-cue" style={{ opacity: copyFade }} aria-hidden="true">
            <span>Scroll</span>
            <i />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
