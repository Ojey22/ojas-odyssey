// =====================================================================
//  EVERYTHING YOU NEED TO EDIT LIVES IN THIS FILE.
//  Leave a value as "" (or []) and the site shows a clear placeholder
//  instead of a broken link. Nothing here is made up: it comes from your
//  previous portfolio and your brief.
// =====================================================================

export const profile = {
  name: "Ojas Srivastava",
  firstName: "Ojas",
  lastName: "Srivastava",
  headline: "Building digital experiences where logic meets imagination.",
  intro: "Computer Science Engineering student exploring technology, software development and creative digital experiences.",
  email: "ojassrivastava22@gmail.com",
  resume: "", // put the PDF at public/resume.pdf, then set this to "/resume.pdf"
};

// Full profile URLs. Empty ones are shown as "not added yet".
export const socials = {
  linkedin: "https://www.linkedin.com/in/ojas-srivastava-246b24385",
  github: "https://github.com/Ojey22",
  instagram: "https://www.instagram.com/sojaojass",
};

export const about = [
  "I'm a Computer Science Engineering student drawn to the point where software meets design. I like products that work well and feel good to use.",
  "I learn by building: side projects, hackathons and college clubs have taught me more than any syllabus. When a new technology catches my eye, I make something with it.",
  "I break problems into small testable steps, ship early, and keep refining based on what I learn.",
  "I also take part in events, with experience in operations, partnership, marketing and design teams, using tools like Canva, Figma and Adobe Express.",
];

export const skills = [
  { id: "languages", title: "Programming Languages", short: "Languages", items: ["C++", "Python", "JavaScript", "Java"] },
  { id: "frontend", title: "Frontend Development", short: "Frontend", items: ["React", "HTML & CSS", "Tailwind CSS", "Framer Motion"] },
  { id: "backend", title: "Backend Development", short: "Backend", items: ["Node.js", "Express", "REST APIs", "MongoDB"] },
  { id: "tools", title: "Tools & Technologies", short: "Tools", items: ["Git & GitHub", "VS Code", "Linux", "Vite"] },
  { id: "creative", title: "Creative Tools", short: "Creative", items: ["Figma", "Photoshop", "Canva", "Adobe Express"] },
  { id: "ai", title: "AI Tools", short: "AI", items: [] }, // add the names, e.g. items: ["Tool one", "Tool two"]
];

// Your old portfolio only held sample projects, so these three are empty on purpose.
// Fill in what you have. Add or remove objects freely.
//   image : screenshot path, e.g. "/projects/app.webp" (replaces the painting)
//   art   : the painting shown while there is no screenshot
export const projects = [
  { id: "afterlight", ordinal: "First labour", title: "AFTERLIGHT", summary: "An immersive cinematic journey through procedurally generated cosmic environments, where volumetric nebulae evolve in response to an original soundtrack.", problem: "Creating a visually rich, interactive space experience that runs directly in the browser while maintaining smooth performance across different hardware.", role: "Creative direction and development, including procedural graphics, custom shaders, WebGL rendering, audio-reactive visuals, cinematic camera choreography and performance optimization.", stack: ["JavaScript",
      "WebGL 2",
      "GLSL",
      "Web Audio API",
      "HTML",
      "CSS"], github: "https://github.com/Ojey22/Afterlight", live: "https://afterlight-cinematic.vercel.app/", image: "",
    art: "/art/labours/apples.webp", artAlt: "Painting of three golden apples hanging from an olive-leaved branch above a sunset sea", tone: "terracotta" },
  { id: "pixel-arcade", ordinal: "Second labour", title: "PIXEL ARCADE", summary: "A retro-inspired arcade platform featuring four original browser games, brought together through a unified pixel-art launcher and shared design system.", problem: "Creating multiple distinct gaming experiences within one cohesive arcade platform, with consistent controls, audio, visual identity and responsive gameplay.", role: "Game development and creative direction, building the arcade launcher, gameplay systems, pixel-art rendering, procedural audio, shared UI components and interactive experiences.", stack: ["HTML",
    "CSS",
    "JavaScript",
    "Canvas API",
    "WebGL 2",
    "Web Audio API"], github: "https://github.com/Ojey22/Pixel-Arcade", live: "https://pixel-arcade-weld-zeta.vercel.app/", image: "",
    art: "/art/labours/hydra.webp", artAlt: "Painting of a five-headed bronze hydra rising from a teal sea", tone: "teal" },
  { id: "three", ordinal: "Third labour", title: "", summary: "", problem: "", role: "", stack: [], github: "", live: "", image: "",
    art: "/art/labours/amphora.webp", artAlt: "Painting of a black-figure amphora showing Athena, on a marble plinth under a night sky", tone: "lapis" },
];

// The voyage is drawn in this order. Leave period as "" if you don't want a date shown;
// "mark" is then used as the label on the chart.
export const experience = [
  { period: "2025 – Present", kind: "Education", title: "B.Tech, Computer Science Engineering", org: "BML Munjal University",
    description: "Building foundations in software engineering, algorithms and applied computing through coursework and hands-on projects." },
  { period: "", mark: "Operations", kind: "Events", title: "Operations and partnerships", org: "Event teams",
    description: "Experience working in the operations and partnership teams for events." },
  { period: "", mark: "Design", kind: "Events", title: "Marketing and design", org: "Event teams",
    description: "Experience in the marketing and design teams, using tools like Canva, Figma and Adobe Express." },
];

export const pantheon = [
  { id: "athena", name: "Athena", greek: "ΑΘΗΝΑ", epithet: "Goddess of wisdom", virtues: ["Strategy", "Intelligence", "Wisdom"], ground: "#56384F",
    line: "Clear thought, patient craft and a steady hand: planning before the first line of code is written, then the courage to act on the plan." },
  { id: "zeus", name: "Zeus", greek: "ΖΕΥΣ", epithet: "King of the Olympians", virtues: ["Leadership", "Ambition", "Vision"], ground: "#315D83",
    line: "The energy of ambitious ideas and decisive action, and the responsibility that comes with leading." },
  { id: "odysseus", name: "Odysseus", greek: "ΟΔΥΣΣΕΥΣ", epithet: "King of Ithaca", virtues: ["Curiosity", "Resilience", "Problem-solving"], ground: "#7C3A2A",
    line: "The spirit of debugging and experiment: finding another way forward when the first route fails." },
  { id: "poseidon", name: "Poseidon", greek: "ΠΟΣΕΙΔΩΝ", epithet: "God of the sea", virtues: ["Depth", "Exploration", "Adaptability"], ground: "#1F5557",
    line: "Curiosity that refuses to stay in one place, and the calm to cross uncertain water without losing direction." },
  { id: "hermes", name: "Hermes", greek: "ΕΡΜΗΣ", epithet: "Messenger of the gods", virtues: ["Speed", "Communication", "Creativity"], ground: "#4D5A3A",
    line: "Clever tools and quick wit, moving ideas between people, teams and entirely different worlds." },
  { id: "circe", name: "Circe", greek: "ΚΙΡΚΗ", epithet: "Enchantress of Aeaea", virtues: ["Transformation", "Imagination"], ground: "#3F2E55",
    line: "The creative spark that turns familiar ingredients into something unexpected, and the patience to refine it." },
];

export const closing = "The sea is wide. Send word, and let's see where it carries us.";

/** True when a value has been filled in with something real. */
export const isSet = (value) => typeof value === "string" && value.trim() !== "" && !/example\.com/i.test(value);
