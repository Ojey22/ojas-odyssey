// Education and experience as a sea chart. The ship sails the route as you scroll; every entry stays readable.
import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { experience } from "../content.js";
import { Words, useMediaQuery } from "../lib/motion.jsx";

const ROUTE = "M70 575C150 560 190 500 270 478S470 262 700 268S930 492 1130 440S1270 330 1350 292";
const STOPS = [[270, 478], [700, 268], [1130, 440]]; // points on ROUTE
const STOP_AT = [0.17, 0.5, 0.83];

function Chart({ progress, active }) {
  const route = useRef(null);
  const ship = useRef(null);
  const reduce = useReducedMotion();
  const drawn = useTransform(progress, [0, 1], [0.001, 1]);

  const sail = (v) => {
    const path = route.current;
    if (!path || !ship.current) return;
    const length = path.getTotalLength();
    const at = path.getPointAtLength(length * v);
    const ahead = path.getPointAtLength(Math.min(length, length * v + 6));
    const tilt = Math.max(-14, Math.min(14, (Math.atan2(ahead.y - at.y, ahead.x - at.x) * 180) / Math.PI));
    ship.current.setAttribute("transform", `translate(${at.x} ${at.y}) rotate(${tilt * 0.5})`);
  };
  useMotionValueEvent(progress, "change", sail);

  return (
    <svg className="chart" viewBox="0 120 1400 520" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label={`Illustrated sea chart with a route through ${experience.length} milestones: ${experience.map((e) => e.title).join(", then ")}`}>
      <image href="/art/voyage/coast.svg" x="0" y="0" width="1400" height="760" />
      <g className="chart-lines">
        {[200, 320, 440, 560].map((y) => <line key={y} x1="0" x2="1400" y1={y} y2={y} />)}
        {[200, 400, 600, 800, 1000, 1200].map((x) => <line key={x} x1={x} x2={x} y1="0" y2="760" />)}
      </g>
      <g className="chart-rose" transform="translate(1230 215)">
        <circle r="46" />
        <circle r="36" />
        <path d="M0-66L9-9L66 0L9 9L0 66L-9 9L-66 0L-9-9Z" />
        <text y="-74">N</text>
      </g>
      <path ref={route} className="chart-route-faint" d={ROUTE} />
      <motion.path className="chart-route" d={ROUTE} style={{ pathLength: reduce ? 1 : drawn }} />
      {experience.map((item, i) => {
        const [x, y] = STOPS[i % STOPS.length];
        return (
          <g key={item.title} className={`chart-stop ${i <= active ? "is-reached" : ""} ${i === active ? "is-here" : ""}`} transform={`translate(${x} ${y})`}>
            <circle className="chart-ripple" r="16" />
            <circle className="chart-pin" r="12" />
            <circle className="chart-dot" r="4" />
            <text y={i === 1 ? -62 : 52}>{item.period || item.mark}</text>
          </g>
        );
      })}
      <g ref={ship} className="chart-ship" transform={`translate(${reduce ? "1350 292" : "70 575"})`}>
        <image href="/art/hero/ship.webp" x="-52" y="-66" width="104" height="74" />
      </g>
    </svg>
  );
}

export default function Voyage() {
  const section = useRef(null);
  const reduce = useReducedMotion();
  const roomy = useMediaQuery("(min-width: 960px) and (min-height: 660px)");
  const pinned = roomy && !reduce && experience.length === STOPS.length;
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: section, offset: pinned ? ["start start", "end end"] : ["start 0.8", "end 0.7"] });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const reached = STOP_AT.reduce((n, at, i) => (v >= at - 0.04 ? i : n), 0);
    setActive(Math.min(experience.length - 1, reached));
  });

  return (
    <section id="experience" ref={section} className={`voyage ${pinned ? "is-pinned" : ""}`} tabIndex={-1} aria-labelledby="experience-title">
      <div className="voyage-pin">
        <header className="wrap voyage-head">
          <Words className="display" id="experience-title" text="The Voyage So Far" />
          <p>Education and event experience.</p>
        </header>
        <div className="wrap voyage-chart">
          <Chart progress={scrollYProgress} active={reduce ? experience.length - 1 : active} />
        </div>
        <ol className="wrap voyage-log">
          {experience.map((item, i) => (
            <li key={item.title} className={pinned && i === active ? "is-here" : ""}>
              <p className="voyage-when">{item.period ? <><time>{item.period}</time><span>{item.kind}</span></> : <b>{item.kind}</b>}</p>
              <h3>{item.title}</h3>
              <p className="voyage-org">{item.org}</p>
              <p className="voyage-text">{item.description}</p>
            </li>
          ))}
        </ol>
        <p className="wrap voyage-credit">The route is illustrative; the stops are chapters, not places. Coastlines: GSHHG shoreline data.</p>
      </div>
    </section>
  );
}
