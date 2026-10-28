# Mobile scroll UX — Timeline & Convergence

**Date:** 2026-10-28  
**Status:** Approved direction (Approach 1 — targeted hybrid)  
**Goal:** Make timeline and Convergence (Cloud / IoT / Network) usable and readable on phones without removing the desktop cinematic scroll.

## Problem

1. **Timeline** maps vertical page scroll onto a horizontal track via a sticky stage and tall runway. Once JS runs, native sideways swipe is disabled (`overflow-x: hidden`). On mobile this feels like a long “stuck” vertical scroll with little discoverability.
2. **Convergence** already skips pin on small viewports, but labels stay in a cramped three-column row and the SVG/motion can still feel awkward on narrow screens.
3. Broader mobile polish is needed only where these (and nearby) sections cause overflow or tight rhythm — not a full redesign.

## Decisions

| Decision            | Choice                                                    |
| ------------------- | --------------------------------------------------------- |
| Breakpoint          | Mobile = `< 768px` (`md`); desktop keeps current behavior |
| Timeline mobile     | Native horizontal swipe + snap; no sticky runway          |
| Timeline desktop    | Keep sticky vertical→horizontal scrub                     |
| Convergence mobile  | No pin; light scrub; stacked labels; safe SVG             |
| Convergence desktop | Keep pin + scrub                                          |
| Scope               | Timeline, Convergence, light global mobile fixes only     |
| Out of scope        | Portal, 3D sculpture rewrite, brand/color overhaul        |

## Timeline

### Desktop (≥768px)

Unchanged: sticky `[data-stage]`, runway height = stage + horizontal overflow, vertical scroll drives `scrollLeft`. Reduced-motion still skips the pin path.

### Mobile (<768px)

1. **Do not** apply sticky stage, runway height, or `overflow-x: hidden`.
2. Keep native `overflow-x-auto`, `snap-x` / `snap-mandatory`, and existing edge fade mask.
3. Card column width slightly narrower so roughly **1.15 cards** peek (hint that more exists).
4. UI affordances:
   - Short “Swipe for dates” hint near the track; hide after first horizontal scroll or tap.
   - Dot indicators under the track; active dot tracks nearest snapped milestone.
5. Accessibility: track remains focusable; aria-label updated to mention swipe; dots are decorative or use `aria-hidden` if redundant with focusable track.
6. Status coloring (`past` / `now` / `next`) continues via existing `initTimeline` — no change to milestone data.

### Implementation notes

- Gate the runway/pin logic with `matchMedia('(min-width: 768px)')` (and existing reduced-motion check).
- On breakpoint change (resize / rotate), tear down or re-apply layout cleanly (resize listener already exists).
- Prefer enhancing `Timeline.tsx` inline script + markup; keep `timeline.ts` status logic untouched unless dots need a shared scroll listener.

## Convergence (Cloud / IoT / Network)

### Desktop

Unchanged: GSAP ScrollTrigger pin on `.convergence-stage`, scrubbed node convergence, progress bar.

### Mobile

1. Keep **no pin** (current `convergence-motion.ts` already).
2. Keep light scrub with shorter transform distances (already lighter than desktop); ensure start/end transforms do not clip nodes outside the visible SVG box.
3. **Labels:** stack vertically (single column) with readable title (~19–22px) and body (~13–14px); adequate gap; full width within container.
4. Progress bar: either a thin non-pinned scrub indicator or remain hidden if it adds noise — prefer **show a thin bar** if scrub still runs, else hide.
5. Heading / art spacing: tighten vertical padding so the section is one glanceable block without forcing a tall scroll.

### Implementation notes

- CSS in `Convergence.astro` media query (`max-width: 767px`): label grid → 1 column; SVG overflow visible/safe.
- Motion file: only adjust if clipping or scrub length still feels long on phones.

## Light global mobile

Only fix clear breaks tied to this work:

- Prevent horizontal page overflow from Timeline / Convergence (masks, absolute orbs, peek cards).
- Section padding rhythm for those sections on small screens (already partly handled; adjust if uneven after swipe UI).
- Do **not** redesign Tracks, Prizes, Hero, or Portal unless a regression is introduced by these changes.

## Success criteria

- On a ~390px-wide viewport: user can swipe the timeline sideways; page does not feel locked in a long pin runway.
- Dots / hint make “more milestones” obvious within one glance.
- Convergence labels readable without horizontal squeeze; no clipped IoT/Cloud/Network nodes.
- Desktop (≥768px) visual and scroll behavior match pre-change baseline.
- `prefers-reduced-motion: reduce` still avoids pin/scrub heaviness.
- No new dependencies.

## Files likely touched

- `src/features/hackathon/sections/Timeline.tsx` (markup + scroll script)
- `src/features/hackathon/sections/Convergence.astro` (layout CSS)
- `src/app/convergence-motion.ts` (only if mobile scrub/clip needs tweak)
- Optional small styles if hint/dots need shared tokens

## Non-goals

- Replacing Convergence with a tap carousel
- Vertical stacked timeline cards (Approach 2)
- Changing milestone content or dates
- Portal / auth mobile work
