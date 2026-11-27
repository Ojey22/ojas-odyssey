# The Odyssey: Ojas Srivastava's portfolio

A digital journey through code, creativity and mythology. The page runs through one day at sea: golden hour in the hero, daylight in About, dusk in the Pantheon, night in Skills, saturated colour for the Labours, open water for the Voyage and a sunset to finish.

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm run dev       # local development
npm run build     # production build into dist/
npm run preview   # serve the production build
```

Use a fresh `npm install`; don't copy `node_modules` between computers.

To publish on Vercel or Netlify, use `npm run build` as the build command and `dist` as the output folder.

## Add your details

Almost everything you'd edit is in **`src/content.js`**. An empty value shows as a clear placeholder, never as a broken link.

| What | Where |
| --- | --- |
| Email | `profile.email` (also switches on the contact form's email hand-off) |
| LinkedIn, GitHub, Instagram | `socials` (full URLs) |
| Résumé | put the PDF at `public/resume.pdf`, then set `profile.resume` to `"/resume.pdf"` |
| Projects | `projects`: `title`, `summary`, `problem`, `role`, `stack`, `github`, `live`, `image` |
| About, skills, experience, Pantheon text, closing line | `about`, `skills`, `experience`, `pantheon`, `closing` |

An example project:

```js
{ id: "one", ordinal: "First labour",
  title: "Your project name",
  summary: "One sentence on what it does.",
  problem: "What needed solving.",
  role: "What you personally did.",
  stack: ["React", "Node.js"],
  github: "https://github.com/you/repo",
  live: "",                              // leave "" if there is none
  image: "/projects/your-screenshot.webp", // file in public/projects/; "" keeps the painting
  art: "/art/labours/apples.webp", artAlt: "…", tone: "terracotta" }
```

Notes on editing:

- On large screens the project spreads slide over one another. If a case study grows too long to fit one screen, they switch to normal scrolling by themselves.
- The Skills dial draws one ring per category. Five or six look best.
- The Voyage chart has three stops. If you change the number of experience entries, update `STOPS` and `STOP_AT` in `src/sections/Voyage.jsx`. Until then the chart stops pinning, and every entry is still listed.
- After you have a domain, change the `og:image` line in `index.html` to a full URL (`https://your-domain/social-card.jpg`) so link previews show the picture.

## How it's put together

```
src/
  content.js          all text and links
  App.jsx             section order
  components/Nav.jsx
  sections/           Hero, SeaCanvas, About, Pantheon, Craft, Labours, Voyage, Contact
  lib/motion.jsx      shared easing, durations, text reveal, on-screen detection
  lib/smoothScroll.js Lenis, plus in-page link handling
  styles/tokens.css   colour, type, spacing, borders, shadows, timing, breakpoints
  styles/*.css        one file per section
public/art/           finished artwork (WebP and SVG)
art/                  code and source images that generate the artwork (see art/README.md)
```

Stack: React, Vite, Framer Motion, Lenis and Lucide. The moving sea is a single hand-written WebGL shader, so there is no Three.js or GSAP.

Type: Marcellus (inscriptions), Cormorant Garamond (editorial), DM Sans (interface) and Cardo (Greek lettering), loaded from Google Fonts.

## Motion, performance and accessibility

- One WebGL canvas at most, drawn at reduced resolution and 30 fps, paused when off screen or in a hidden tab. Phones, upright tablets, touch devices and reduced-motion visitors get a still painting instead.
- Smooth scrolling is used only with a mouse or trackpad, and its frame loop stops when the page stops.
- With "reduce motion" switched on, nothing pins or stacks and the ambient movement is off.
- Everything works by keyboard; the mobile menu closes with Escape; the case study is a native dialog.

## Credits

Coastlines on the Voyage chart come from the GSHHG shoreline database. The route on the chart is illustrative.

## What was left behind from the previous portfolio

Your old ZIP is untouched. These files were not carried over, so check where they came from before reusing any of them:

- `odyssey-vase-reference.png` and the video made from it: it looks like a published book cover, with a publisher's logo on it.
- `trojan-horse.jpeg`, `strait-scylla-charybdis.jpg`, and the duel and dusk paintings: no source or licence is recorded.
