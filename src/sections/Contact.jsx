// The end of the day: a sunset harbour, a ship heading out as you scroll, and a letter to send.
import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Check, Copy, Github, Instagram, Linkedin, Mail } from "lucide-react";
import { closing, isSet, profile, socials } from "../content.js";
import Trireme from "../components/Trireme.jsx";
import { Words, useLive } from "../lib/motion.jsx";
import { scrollToTarget } from "../lib/smoothScroll.js";

// on a narrow phone the address breaks after the @, never in the middle of a word
const [mailName, mailDomain] = profile.email.split("@");

const CHANNELS = [
  { label: "Email", Icon: Mail, value: profile.email, href: `mailto:${profile.email}`, shown: profile.email, text: mailDomain && <>{mailName}@<wbr />{mailDomain}</> },
  { label: "LinkedIn", Icon: Linkedin, value: socials.linkedin, href: socials.linkedin, shown: "View profile" },
  { label: "GitHub", Icon: Github, value: socials.github, href: socials.github, shown: "View repositories" },
  { label: "Instagram", Icon: Instagram, value: socials.instagram, href: socials.instagram, shown: "View profile" },
];

const EMPTY = { name: "", email: "", message: "" };
const check = (v) => ({
  name: v.name.trim().length < 2 ? "Enter your name." : "",
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()) ? "" : "Enter an email address like name@example.com.",
  message: v.message.trim().length < 10 ? "Write at least 10 characters." : "",
});

function Letter() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const ready = isSet(profile.email);

  const set = (key) => (e) => {
    setValues({ ...values, [key]: e.target.value });
    setErrors({ ...errors, [key]: "" });
    setStatus("");
    setCopied(false);
  };
  const body = () => `${values.message.trim()}\n\n${values.name.trim()} (${values.email.trim()})`;

  const submit = (e) => {
    e.preventDefault();
    const found = check(values);
    setErrors(found);
    const first = Object.keys(found).find((k) => found[k]);
    if (first) {
      e.target.elements[first].focus();
      return;
    }
    if (!ready) {
      setStatus("No email address has been added to this site yet, so the letter can't be sent. Copy your message to keep it.");
      return;
    }
    window.location.href = `mailto:${profile.email}?subject=${encodeURIComponent(`Portfolio message from ${values.name.trim()}`)}&body=${encodeURIComponent(body())}`;
    setStatus(`Your email app should open with the letter ready. If it doesn't, copy the message and send it to ${profile.email}.`);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body());
      setCopied(true);
    } catch {
      setStatus("Copying is blocked in this browser. Select the message text and copy it by hand.");
    }
  };

  const field = (key, label, Tag, extra) => (
    <div className="field">
      <label htmlFor={`f-${key}`}>{label}</label>
      <Tag id={`f-${key}`} name={key} value={values[key]} onChange={set(key)} aria-invalid={errors[key] ? true : undefined} aria-describedby={errors[key] ? `e-${key}` : undefined} {...extra} />
      {errors[key] && <p className="field-error" id={`e-${key}`}>{errors[key]}</p>}
    </div>
  );

  return (
    <form className="letter" onSubmit={submit} noValidate aria-label="Write a message">
      {field("name", "Your name", "input", { autoComplete: "name" })}
      {field("email", "Your email", "input", { type: "email", autoComplete: "email" })}
      {field("message", "Your message", "textarea", { rows: 4 })}
      <div className="letter-actions">
        <button type="submit" className="btn btn-gold">Send message</button>
        <button type="button" className="btn" onClick={copy} disabled={!values.message.trim()}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? "Copied" : "Copy message"}
        </button>
      </div>
      <p className="letter-status" role="status">{status}</p>
    </form>
  );
}

export default function Contact() {
  const scene = useRef(null);
  const [liveRef, live] = useLive();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: scene, offset: ["start start", "end 0.65"] });
  // Positions are percentages of the painting, whose horizon is at 66%. The ship's waterline never goes above it.
  const t = (from, to, still) => (reduce ? [still, still] : [from, to]);
  const shipLeft = useTransform(scrollYProgress, [0, 1], t("52%", "55%", "53%"));
  const shipTop = useTransform(scrollYProgress, [0, 1], t("77%", "67.2%", "71%"));
  const shipScale = useTransform(scrollYProgress, [0, 1], t(1, 0.3, 0.6));

  return (
    <section id="contact" className="contact" tabIndex={-1} aria-labelledby="contact-title">
      <div className="harbour" ref={scene}>
        <div className="harbour-stage" ref={liveRef} data-live={live || undefined}>
          <div className="harbour-painting">
            <img className="harbour-sky" src="/art/contact/sunset.webp" width="1900" height="1209" loading="lazy" decoding="async" alt="Painting of a sunset over the sea with a temple on a rocky headland" />
            <motion.div className="harbour-ship" style={{ left: shipLeft, top: shipTop, scale: shipScale }} aria-hidden="true">
              <Trireme />
            </motion.div>
          </div>
        </div>
        <header className="harbour-title wrap">
          <Words className="display" id="contact-title" text="Send Word Across the Sea" />
          <p>Contact me about a project, an internship or an idea.</p>
        </header>
      </div>

      <div className="contact-body">
        <div className="wrap contact-grid">
          <ul className="channels">
            {CHANNELS.map(({ label, Icon, value, href, shown, text }) => (
              <li key={label}>
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                <span className="channel-name">{label}</span>
                {isSet(value)
                  ? <a href={href} {...(label === "Email" ? {} : { target: "_blank", rel: "noopener noreferrer" })} aria-label={`${label}: ${shown}`}>{text || shown}</a>
                  : <span className="pending">Not added yet</span>}
              </li>
            ))}
            {isSet(profile.resume) && (<li><span /><span className="channel-name">Résumé</span><a href={profile.resume} target="_blank" rel="noopener noreferrer">Open PDF</a></li>)}
          </ul>
          <Letter />
        </div>

        <footer className="footer wrap">
          <p className="footer-closing">{closing}</p>
          <div className="footer-line">
            <span>© {new Date().getFullYear()} {profile.name}</span>
            <button type="button" className="btn" onClick={() => { scrollToTarget(0); document.getElementById("home")?.focus({ preventScroll: true }); }}>Return to the beginning</button>
          </div>
          {/* drawn as SVG so the word fills the width exactly, whichever typeface loads */}
          <svg className="footer-name" viewBox="0 0 1000 188" aria-hidden="true">
            <text x="0" y="176" textLength="1000" lengthAdjust="spacingAndGlyphs">ODYSSEY</text>
          </svg>
        </footer>
      </div>
    </section>
  );
}
