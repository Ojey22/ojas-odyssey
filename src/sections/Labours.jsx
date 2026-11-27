// Projects as editorial spreads. On wide screens each one slides over the last like a new plate being laid down.
import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Github, X } from "lucide-react";
import { isSet, projects } from "../content.js";
import { DUR, EASE, Words, useMediaQuery } from "../lib/motion.jsx";
import { pauseScroll, resumeScroll } from "../lib/smoothScroll.js";

const title = (p) => p.title || "Untitled project";
const summary = (p) => p.summary || "This case study is still being written.";
const Missing = ({ children = "To be added" }) => <span className="pending">{children}</span>;

function Links({ project }) {
  return (
    <>
      {isSet(project.github)
        ? <a className="btn" href={project.github} target="_blank" rel="noopener noreferrer"><Github size={17} aria-hidden="true" />View code on GitHub</a>
        : <span className="labour-nolink">GitHub link <Missing>to be added</Missing></span>}
      {isSet(project.live) && <a className="btn" href={project.live} target="_blank" rel="noopener noreferrer">Visit the live project</a>}
    </>
  );
}

function CaseStudy({ project, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el.open) el.showModal();
    pauseScroll();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      resumeScroll();
    };
  }, []);
  return (
    <dialog ref={dialog} className="case" aria-labelledby="case-title" data-lenis-prevent onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div className="case-sheet">
        <button type="button" className="case-close" onClick={() => dialog.current.close()} autoFocus>
          <X size={18} aria-hidden="true" />Close
        </button>
        <img className="case-banner" src={project.image || project.art} alt={project.image ? `Screenshot of ${title(project)}` : project.artAlt} />
        <div className="case-body">
          <p className="case-ordinal">{project.ordinal}</p>
          <h3 id="case-title">{title(project)}</h3>
          <p className="case-summary">{summary(project)}</p>
          <dl>
            <div><dt>The problem</dt><dd>{project.problem || <Missing />}</dd></div>
            <div><dt>My role and contribution</dt><dd>{project.role || <Missing />}</dd></div>
            <div><dt>Technologies</dt><dd>{project.stack.length ? project.stack.join(", ") : <Missing />}</dd></div>
            <div><dt>Live project</dt><dd>{isSet(project.live) ? <a href={project.live} target="_blank" rel="noopener noreferrer">{project.live}</a> : "No live link yet"}</dd></div>
          </dl>
          <div className="case-links"><Links project={project} /></div>
        </div>
      </div>
    </dialog>
  );
}

function Spread({ project, index, total, progress, stacked, onOpen }) {
  const reduce = useReducedMotion();
  // watch the plate, not the art: an element clipped by its own reveal may never count as "in view"
  const plate = useRef(null);
  const seen = useInView(plate, { once: true, amount: 0.15 });
  const span = Math.max(1, total - 1);
  const range = [index / span, (index + 1) / span];
  const scale = useTransform(progress, range, [1, stacked && index < total - 1 ? 0.9 : 1]);
  const shade = useTransform(progress, range, [0, stacked && index < total - 1 ? 0.55 : 0]);

  const lean = (e) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty("--my", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };
  const settle = (e) => {
    e.currentTarget.style.setProperty("--mx", 0);
    e.currentTarget.style.setProperty("--my", 0);
  };

  return (
    <li className={`labour tone-${project.tone} ${index % 2 ? "is-mirrored" : ""}`}>
      <motion.article ref={plate} className="labour-plate" style={stacked ? { scale } : undefined} aria-labelledby={`labour-${project.id}`}>
        <motion.button type="button" className="labour-art" onClick={onOpen} onPointerMove={lean} onPointerLeave={settle}
          aria-label={`Open the case study for ${title(project)}, ${project.ordinal.toLowerCase()}`}
          initial={reduce ? false : { clipPath: "inset(18% 22% 18% 22%)" }} animate={{ clipPath: reduce || seen ? "inset(0% 0% 0% 0%)" : "inset(18% 22% 18% 22%)" }}
          transition={{ duration: DUR.scene, ease: EASE }}>
          <img src={project.image || project.art} width="960" height="1104" loading="lazy" decoding="async" alt={project.image ? `Screenshot of ${title(project)}` : project.artAlt} />
          <span className="labour-reveal" aria-hidden="true">
            <span>{project.stack.length ? project.stack.join(", ") : "Open the case study"}</span>
          </span>
        </motion.button>
        <div className="labour-copy">
          <p className="labour-ordinal">{project.ordinal}</p>
          <h3 id={`labour-${project.id}`} className={project.title ? "" : "is-pending"}>{title(project)}</h3>
          <p className="labour-summary">{summary(project)}</p>
          <dl className="labour-meta">
            <div><dt>Problem solved</dt><dd>{project.problem || <Missing />}</dd></div>
            <div><dt>My role</dt><dd>{project.role || <Missing />}</dd></div>
            <div><dt>Built with</dt><dd>{project.stack.length ? <ul>{project.stack.map((t) => <li key={t}>{t}</li>)}</ul> : <Missing />}</dd></div>
          </dl>
          <div className="labour-actions">
            <button type="button" className="btn btn-gold" onClick={onOpen}>Open case study</button>
            <Links project={project} />
          </div>
        </div>
        {stacked && <motion.span className="labour-shade" style={{ opacity: shade }} aria-hidden="true" />}
      </motion.article>
    </li>
  );
}

/** Spreads only stack when every one fits on a single screen; long case studies scroll normally instead. */
function useAllFit(list, enabled) {
  const [fits, setFits] = useState(true);
  useEffect(() => {
    if (!enabled) return undefined;
    const copies = [...list.current.querySelectorAll(".labour-copy")];
    const measure = () => setFits(copies.every((copy) => {
      const plate = getComputedStyle(copy.parentElement);
      return copy.offsetHeight + parseFloat(plate.paddingTop) + parseFloat(plate.paddingBottom) <= window.innerHeight;
    }));
    const observer = new ResizeObserver(measure);
    copies.forEach((copy) => observer.observe(copy));
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [list, enabled]);
  return fits;
}

export default function Labours() {
  const stack = useRef(null);
  const [open, setOpen] = useState(null);
  const reduce = useReducedMotion();
  const roomy = useMediaQuery("(min-width: 960px) and (min-height: 680px)");
  const fits = useAllFit(stack, roomy && !reduce);
  const stacked = roomy && !reduce && fits;
  const { scrollYProgress } = useScroll({ target: stack, offset: ["start start", "end end"] });

  return (
    <section id="projects" className="labours" tabIndex={-1} aria-labelledby="projects-title">
      <header className="labours-head wrap">
        <Words className="display" id="projects-title" text="The Labours" />
        <p>Projects, each told as a case study: the problem, my part in it, and what it was built with.</p>
        <img src="/art/obj/wreath.webp" alt="" width="520" height="504" loading="lazy" />
      </header>
      <ol className={`labour-stack ${stacked ? "is-stacked" : ""}`} ref={stack}>
        {projects.map((project, index) => (
          <Spread key={project.id} project={project} index={index} total={projects.length} progress={scrollYProgress} stacked={stacked} onOpen={() => setOpen(project)} />
        ))}
      </ol>
      {open && <CaseStudy project={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
