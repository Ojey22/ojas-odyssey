import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import Nav from "./components/Nav.jsx";
import Hero from "./sections/Hero.jsx";
import About from "./sections/About.jsx";
import Pantheon from "./sections/Pantheon.jsx";
import Craft from "./sections/Craft.jsx";
import Labours from "./sections/Labours.jsx";
import Voyage from "./sections/Voyage.jsx";
import Contact from "./sections/Contact.jsx";
import { handleAnchor, startSmoothScroll } from "./lib/smoothScroll.js";

export default function App() {
  useEffect(() => {
    const stop = startSmoothScroll();
    document.addEventListener("click", handleAnchor);
    // the page is rendered by script, so honour a #section in the address once it exists
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => {
      document.removeEventListener("click", handleAnchor);
      stop();
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#about">Skip to content</a>
      <Nav />
      <main>
        <Hero />
        <About />
        <Pantheon />
        <Craft />
        <Labours />
        <Voyage />
        <Contact />
      </main>
    </MotionConfig>
  );
}
