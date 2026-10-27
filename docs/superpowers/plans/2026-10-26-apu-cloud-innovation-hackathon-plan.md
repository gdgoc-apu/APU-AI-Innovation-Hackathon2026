# APU Cloud Innovation Hackathon 2026 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a responsive, polished single-page hackathon landing site for GDGOC APU.

**Architecture:** Use a small Vite React app with structured event content, a single page composition, and CSS-driven layout/motion. Keep interactive behavior isolated to the navigation menu and FAQ accordion.

**Tech Stack:** React, Vite, native CSS, Google Fonts loaded via CSS, Lucide-free inline text/icon treatment to keep dependencies minimal.

**Spec:** `docs/superpowers/specs/2026-10-26-apu-cloud-innovation-hackathon-design.md`

## Global Constraints

- Use a dark editorial event theme with midnight navy, electric cyan, acid lime, warm orange, and off-white.
- Use semantic HTML, keyboard-accessible interactions, visible focus states, responsive layout, and reduced-motion fallbacks.
- Registration links must use one replaceable placeholder URL.
- Do not use em dashes in visible page copy.
- Keep event content in structured arrays/objects.

### Task 1: Scaffold the Vite React app

**Files:**

- Create: `package.json`
- Create: `index.html`
- Create: `src/main.jsx`
- Create: `src/styles.css`

**Interfaces:**

- Produces the runnable `npm run dev` and `npm run build` app shell.

- [ ] Create the minimal package and entry files for a Vite React app.
- [ ] Define the root mount in `src/main.jsx` and import the global stylesheet.
- [ ] Add base reset, font imports, color tokens, and responsive utility styles in `src/styles.css`.
- [ ] Run `npm install` and `npm run build` to verify the scaffold compiles.

### Task 2: Implement the event landing page

**Files:**

- Modify: `src/main.jsx`
- Modify: `src/styles.css`

**Interfaces:**

- `src/main.jsx` exports the page through the root render and keeps event details in arrays for tracks, timeline, and FAQ items.

- [ ] Add sticky navigation, hero, facts strip, tracks, timeline, prizes, join section, FAQ, final CTA, and footer.
- [ ] Add a single `registrationUrl` constant used by every registration button.
- [ ] Add accessible FAQ state with button controls and `aria-expanded` / `aria-controls`.
- [ ] Add CSS for the geometric hero artwork, textured grid, responsive cards, and page-level motion.
- [ ] Run `npm run build` and fix compile errors.

### Task 3: Verify responsive behavior and interaction

**Files:**

- Modify: `src/main.jsx` or `src/styles.css` only if verification finds issues.

- [ ] Start the Vite dev server.
- [ ] Open the page in a browser and check desktop layout, anchor navigation, registration links, and FAQ expansion.
- [ ] Check a narrow mobile viewport for horizontal overflow, readable type, usable buttons, and stacked sections.
- [ ] Confirm `prefers-reduced-motion` disables non-essential animation.
- [ ] Run the final production build.
