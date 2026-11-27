import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { about, experience, profile } from "../content.js";
import { EASE, Words } from "../lib/motion.jsx";

/** Your photo, whole. The slider underneath, never on top of it, trades it for an engraver's plate. */
function TwoReadings() {
  const [value, setValue] = useState(100); // 100 = the photograph, 0 = the engraving

  return (
    <figure className="readings">
      <div className="readings-frame" style={{ "--split": `${value}%` }}>
        <img className="readings-photo" src="/art/about/photo.webp" width="960" height="1246" loading="lazy" decoding="async"
          alt={`${profile.name}, smiling, in glasses and a checked shirt, seated at a table`} />
        <img className="readings-engraved" src="/art/about/engraved.webp" width="960" height="1246" loading="lazy" decoding="async" alt="" />
        {value > 0 && value < 100 && <span className="readings-divider" aria-hidden="true" />}
      </div>
      <figcaption>
        <span>Logic</span>
        <input type="range" min="0" max="100" value={value} aria-label="Switch the portrait between an engraving (logic) and the photograph (imagination)"
          aria-valuetext={`${100 - value} percent engraving, ${value} percent photograph`}
          onChange={(e) => setValue(Number(e.target.value))} />
        <span>Imagination</span>
      </figcaption>
    </figure>
  );
}

/** The opening sentence inks itself in as you read down. */
function ScrollInk({ text }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.92", "end 0.55"] });
  const words = text.split(" ");
  return (
    <p className="about-lead" ref={ref}>
      {words.map((word, i) => (
        <Ink key={i} progress={scrollYProgress} from={i / words.length} to={(i + 1) / words.length} still={reduce}>{word}</Ink>
      ))}
    </p>
  );
}

function Ink({ children, progress, from, to, still }) {
  const opacity = useTransform(progress, [from, to], [0.16, 1]);
  return <><motion.span style={still ? undefined : { opacity }}>{children}</motion.span>{" "}</>;
}

export default function About() {
  const section = useRef(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const reduce = useReducedMotion();
  const columnY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [140, -160]);
  const study = experience.find((e) => e.kind === "Education");
  const events = experience.filter((e) => e.kind === "Events");

  return (
    <section id="about" className="about" ref={section} tabIndex={-1} aria-labelledby="about-title">
      <div className="wrap about-grid">
        <div className="about-art">
          <TwoReadings />
          <motion.img className="about-column" src="/art/obj/column.webp" alt="" width="520" height="770" loading="lazy" style={{ y: columnY }} />
        </div>
        <div className="about-text">
          <Words className="display" id="about-title" text="Beyond the Mortal Form" />
          <p className="subtitle about-subtitle">About me</p>
          <ScrollInk text={about[0]} />
          {about.slice(1).map((paragraph) => <p className="about-body" key={paragraph}>{paragraph}</p>)}
          <dl className="about-facts">
            {study && (<div><dt>Studying</dt><dd>{study.title}<br />{study.org}, {study.period}</dd></div>)}
            {events.length > 0 && (<div><dt>Event teams</dt><dd>{events.map((e) => <span key={e.title}>{e.title}<br /></span>)}</dd></div>)}
          </dl>
        </div>
      </div>
    </section>
  );
}
