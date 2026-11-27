// Skills, set into an Antikythera mechanism: the ancient Greek geared computer.
// One ring per category. The full list beside it is always readable; the mechanism is the way to explore it.
import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { skills } from "../content.js";
import { Words, useLive, useMediaQuery } from "../lib/motion.jsx";

// one ring per category, spread evenly between the hub and the outer gear
const SPACING = (278 - 110) / Math.max(1, skills.length - 1);
const RADII = skills.map((_, i) => 110 + i * SPACING);
const BAND = Math.min(37, SPACING - 4.5);

function teeth(radius, count, depth) {
  let d = "";
  for (let i = 0; i < count; i += 1) {
    const step = (Math.PI * 2) / count;
    const a = i * step;
    [[a, radius], [a + step * 0.28, radius + depth], [a + step * 0.5, radius + depth], [a + step * 0.78, radius]].forEach(([angle, r], k) => {
      d += `${i === 0 && k === 0 ? "M" : "L"}${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`;
    });
  }
  return `${d}Z`;
}

/** Where each word sits on its ring. The chosen ring gathers its words across the top. */
function angles(items, radius, chosen, ring, compact) {
  if (!chosen) return items.map((_, i) => (i * 360) / items.length + ring * 37 + 24);
  // on a phone the lettering is larger (see craft.css), so each word needs a wider share of the ring
  const widths = items.map((s) => (compact ? s.length * 11.4 + 20 : s.length * 8.6 + 26));
  const total = widths.reduce((a, b) => a + b, 0);
  let run = -total / 2;
  return widths.map((w) => {
    const mid = run + w / 2;
    run += w;
    return (mid / radius) * (180 / Math.PI);
  });
}

function Mechanism({ active, setActive, spin }) {
  const compact = useMediaQuery("(max-width: 639px)");
  const reverse = useTransform(spin, (v) => -v * 0.7);
  return (
    <svg className="mechanism" viewBox="-320 -320 640 640" aria-hidden="true">
      <defs>
        <radialGradient id="mech-plate">
          <stop offset="0" stopColor="#2a4a52" />
          <stop offset="1" stopColor="#0d2433" />
        </radialGradient>
        {RADII.map((r) => <path key={r} id={`arc-${r}`} d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0`} />)}
      </defs>
      <circle r="318" fill="url(#mech-plate)" />
      <motion.g style={{ rotate: spin }}>
        <path className="mech-teeth" d={teeth(304, 90, 10)} />
        {Array.from({ length: 72 }, (_, i) => <line key={i} className="mech-tick" x1="0" y1={-304} x2="0" y2={i % 6 ? -299 : -292} transform={`rotate(${i * 5})`} />)}
      </motion.g>
      {skills.map((group, ring) => {
        const r = RADII[ring];
        const chosen = ring === active;
        const place = angles(group.items, r, chosen, ring, compact);
        return (
          <g key={group.id} className={`mech-ring ${chosen ? "is-chosen" : ""}`} onPointerEnter={(e) => e.pointerType === "mouse" && setActive(ring)} onClick={() => setActive(ring)}>
            <circle className="mech-band" r={r + 5} strokeWidth={BAND} />
            <motion.g style={{ rotate: ring % 2 ? spin : reverse }}>
              <circle className="mech-cogs" r={r + BAND / 2 + 6.5} strokeDasharray={`2 ${(2 * Math.PI * (r + BAND / 2 + 6.5)) / (40 + ring * 14) - 2}`} />
            </motion.g>
            {group.items.map((item, i) => (
              <g key={item} className="mech-word" style={{ transform: `rotate(${place[i]}deg)` }}>
                <text dy="0"><textPath href={`#arc-${r}`} startOffset="50%">{item}</textPath></text>
              </g>
            ))}
          </g>
        );
      })}
      <circle className="mech-hub" r="92" />
      <motion.g style={{ rotate: reverse }}>
        <path className="mech-teeth" d={teeth(76, 28, 9)} />
        {[0, 45, 90, 135].map((a) => <line key={a} className="mech-spoke" x1="-76" x2="76" transform={`rotate(${a})`} />)}
      </motion.g>
      <circle className="mech-core" r="58" />
      <text className="mech-core-name" y="2">{skills[active].short || skills[active].title}</text>
      <text className="mech-core-count" y="24">{skills[active].items.length ? `${skills[active].items.length} skills` : "to be added"}</text>
    </svg>
  );
}

export default function Craft() {
  const section = useRef(null);
  const [liveRef, live] = useLive();
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const spin = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-38, 52]);

  return (
    <section id="skills" className="craft" ref={section} tabIndex={-1} aria-labelledby="skills-title">
      <div className="wrap" ref={liveRef} data-live={live || undefined}>
        <header className="craft-head">
          <div>
            <Words className="display" id="skills-title" text="The Athenaeum" />
            <p className="craft-sub">Skills and tools of the craft</p>
          </div>
          <img className="craft-helmet" src="/art/obj/helmet.webp" alt="" width="547" height="834" loading="lazy" />
        </header>
        <div className="craft-grid">
          <div className="craft-machine">
            <Mechanism active={active} setActive={setActive} spin={spin} />
            <p className="craft-note">After the Antikythera mechanism, a geared Greek computer. Choose a ring.</p>
          </div>
          <ul className="craft-index">
            {skills.map((group, i) => (
              <li key={group.id} className={i === active ? "is-chosen" : ""} onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}>
                <h3>
                  <button type="button" aria-pressed={i === active} onClick={() => setActive(i)} onFocus={() => setActive(i)}>{group.title}</button>
                </h3>
                <ul>{group.items.length ? group.items.map((item) => <li key={item}>{item}</li>) : <li className="craft-todo"><span className="pending">To be added</span></li>}</ul>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
