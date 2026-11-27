import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import { Menu, X } from "lucide-react";
import { isSet, profile } from "../content.js";
import { DUR, EASE } from "../lib/motion.jsx";
import { pauseScroll, resumeScroll } from "../lib/smoothScroll.js";

const NAV_LINKS = [
  ["about", "About"],
  ["pantheon", "Pantheon"],
  ["skills", "Skills"],
  ["projects", "Projects"],
  ["experience", "Experience"],
  ["contact", "Contact"],
];

/** Which section sits under the middle of the screen. */
function useCurrentSection() {
  const [current, setCurrent] = useState("home");
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setCurrent(e.target.id)),
      { rootMargin: "-48% 0px -50% 0px" },
    );
    ["home", ...NAV_LINKS.map(([id]) => id)].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return current;
}

export default function Nav() {
  const [open, setOpen] = useState(false);
  const current = useCurrentSection();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });
  const toggle = useRef(null);
  const panel = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    pauseScroll();
    document.documentElement.style.overflow = "hidden";
    const main = document.querySelectorAll("main, footer");
    main.forEach((el) => el.setAttribute("inert", ""));
    panel.current?.querySelector("a")?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    const wide = window.matchMedia("(min-width: 960px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.documentElement.style.overflow = "";
      main.forEach((el) => el.removeAttribute("inert"));
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      resumeScroll();
    };
  }, [open]);

  // Close first, so the page can scroll again before the anchor handler runs.
  const follow = () => {
    document.documentElement.style.overflow = "";
    document.querySelectorAll("main, footer").forEach((el) => el.removeAttribute("inert"));
    resumeScroll();
    setOpen(false);
  };

  return (
    <header className={`nav ${current === "home" ? "is-over-hero" : ""} ${open ? "is-open" : ""}`}>
      <div className="nav-bar">
        <a className="nav-mark" href="#home" onClick={follow}>{profile.name}</a>
        <nav className="nav-links" aria-label="Main">
          {NAV_LINKS.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={current === id ? "location" : undefined}>{label}</a>
          ))}
          {isSet(profile.resume) && <a className="nav-resume" href={profile.resume} target="_blank" rel="noopener noreferrer">Résumé</a>}
        </nav>
        <button ref={toggle} type="button" className="nav-toggle" aria-expanded={open} aria-controls="nav-panel" onClick={() => setOpen((v) => !v)}>
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          <span>{open ? "Close" : "Menu"}</span>
        </button>
      </div>
      <motion.span className="nav-progress" style={{ scaleX: progress }} aria-hidden="true" />
      <AnimatePresence>
        {open && (
          <motion.nav id="nav-panel" ref={panel} className="nav-panel" aria-label="Main" data-lenis-prevent
            initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: DUR.base, ease: EASE }}>
            {NAV_LINKS.map(([id, label]) => (
              <a key={id} href={`#${id}`} onClick={follow} aria-current={current === id ? "location" : undefined}>{label}</a>
            ))}
            {isSet(profile.resume) && <a href={profile.resume} target="_blank" rel="noopener noreferrer">Résumé</a>}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
