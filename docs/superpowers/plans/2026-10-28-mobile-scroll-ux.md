# Mobile Scroll UX (Timeline + Convergence) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On viewports under 768px, make the timeline swipeable (no sticky runway) with hint + dots, and make Convergence labels/SVG readable, while desktop cinematic scroll stays unchanged.

**Architecture:** Extract tiny pure helpers for pin gating and nearest-milestone index (unit-tested). Gate the existing Timeline inline runway script with `min-width: 768px`. Add mobile-only hint/dots markup wired in the same script. Adjust Convergence CSS for stacked labels and overflow safety; show a thin progress bar on mobile when scrub runs. No new dependencies.

**Tech Stack:** Astro, React (Timeline.tsx), vanilla inline script, GSAP ScrollTrigger (convergence-motion), Tailwind utilities, node:test.

**Spec:** `docs/superpowers/specs/2026-10-28-mobile-scroll-ux-design.md`

## Global Constraints

- Mobile breakpoint = `< 768px` (`md`); desktop ≥768px keeps current behavior
- Timeline mobile = native horizontal swipe + snap; no sticky runway
- Timeline desktop = keep sticky vertical→horizontal scrub
- Convergence mobile = no pin; light scrub; stacked labels; safe SVG; thin progress bar if scrub runs
- Convergence desktop = keep pin + scrub
- Scope = Timeline, Convergence, light overflow fixes only
- Out of scope = Portal, 3D sculpture rewrite, brand/color overhaul
- No new dependencies
- Prefer enhancing existing files; do not rewrite motion system

## File map

| File                                                | Role                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------ |
| `src/features/hackathon/timeline-scroll.ts`         | Pure helpers: `shouldPinTimeline`, `nearestMilestoneIndex`                     |
| `tests/timeline-scroll.test.ts`                     | Unit tests for those helpers                                                   |
| `src/features/hackathon/sections/Timeline.tsx`      | Markup (hint, dots, narrower mobile cols) + gated pin script + swipe UI wiring |
| `src/features/hackathon/sections/Convergence.astro` | Mobile label stack, SVG overflow, show thin progress bar                       |
| `src/app/convergence-motion.ts`                     | Only if mobile scrub length/clip still wrong after CSS                         |

---

### Task 1: Timeline scroll helpers (pin gate + nearest index)

**Files:**

- Create: `src/features/hackathon/timeline-scroll.ts`
- Create: `tests/timeline-scroll.test.ts`

**Interfaces:**

- Consumes: nothing
- Produces:
  - `shouldPinTimeline({ desktop, reduceMotion }: { desktop: boolean; reduceMotion: boolean }): boolean`
  - `nearestMilestoneIndex(scrollLeft: number, centers: readonly number[]): number` — returns index of center closest to `scrollLeft + viewportMid` where callers pass precomputed center offsets relative to track start; simpler variant below uses centers as absolute positions along the scroll axis and compares to `scrollLeft + lookAhead` — **implement exactly:**

```ts
/** Pin sticky runway only on desktop when motion is allowed. */
export function shouldPinTimeline(opts: {
  desktop: boolean
  reduceMotion: boolean
}): boolean {
  return opts.desktop && !opts.reduceMotion
}

/**
 * Pick the milestone whose center is nearest to the viewport mid of the track.
 * `centers` are each item's offsetLeft + offsetWidth/2.
 * `viewportMid` is scrollLeft + clientWidth/2.
 */
export function nearestMilestoneIndex(
  viewportMid: number,
  centers: readonly number[],
): number {
  if (centers.length === 0) return 0
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(centers[i]! - viewportMid)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}
```

- [ ] **Step 1: Write the failing test**

Create `tests/timeline-scroll.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  shouldPinTimeline,
  nearestMilestoneIndex,
} from '../src/features/hackathon/timeline-scroll.ts'

test('shouldPinTimeline only when desktop and motion allowed', () => {
  assert.equal(shouldPinTimeline({ desktop: true, reduceMotion: false }), true)
  assert.equal(
    shouldPinTimeline({ desktop: false, reduceMotion: false }),
    false,
  )
  assert.equal(shouldPinTimeline({ desktop: true, reduceMotion: true }), false)
  assert.equal(shouldPinTimeline({ desktop: false, reduceMotion: true }), false)
})

test('nearestMilestoneIndex picks closest center', () => {
  const centers = [100, 300, 500]
  assert.equal(nearestMilestoneIndex(100, centers), 0)
  assert.equal(nearestMilestoneIndex(280, centers), 1)
  assert.equal(nearestMilestoneIndex(490, centers), 2)
  assert.equal(nearestMilestoneIndex(0, []), 0)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/timeline-scroll.test.ts`  
Expected: FAIL (module not found)

- [ ] **Step 3: Write minimal implementation**

Create `src/features/hackathon/timeline-scroll.ts` with the exact functions from **Interfaces** above.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test tests/timeline-scroll.test.ts`  
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/features/hackathon/timeline-scroll.ts tests/timeline-scroll.test.ts
git commit -m "$(cat <<'EOF'
feat: add timeline scroll helpers for mobile pin gating

EOF
)"
```

---

### Task 2: Gate Timeline pin to desktop; restore mobile swipe

**Files:**

- Modify: `src/features/hackathon/sections/Timeline.tsx` (inline `timelineScript` ~L39–98; track className ~L125)
- Note: Inline browser script cannot import ES modules. **Duplicate the `shouldPinTimeline` boolean logic inline** (same conditions) and keep the unit-tested helper as the source of truth for the rule. Comment in script: `// mirrors shouldPinTimeline()`.

**Interfaces:**

- Consumes: rule from Task 1 (`desktop && !reduceMotion`)
- Produces: mobile track scrolls horizontally with snap; desktop behavior unchanged

- [ ] **Step 1: Narrow mobile card columns for peek**

In the track `className` on the `<ol data-track>`, change auto-cols so mobile peeks ~1.15 cards:

- Replace `auto-cols-[16.5rem]` with `auto-cols-[min(16.5rem,78vw)]` (or `auto-cols-[78vw] sm:auto-cols-[16.5rem]`)
- Keep `sm:auto-cols-[18rem]` only if it still peeks; prefer:

```
auto-cols-[min(17rem,78vw)] sm:auto-cols-[18rem]
```

- [ ] **Step 2: Gate pin layout in `timelineScript`**

Inside `layout()`, after clearing styles, change the early-exit / pin condition from only reduced-motion to:

```js
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const desktop = matchMedia('(min-width: 768px)').matches
// mirrors shouldPinTimeline()
if (!desktop || reduceMotion) {
  track.toggleAttribute(
    'data-at-end',
    track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
  )
  return
}
```

Then keep the existing sticky/runway code for the desktop path only.

Also update the scroll handler: on mobile, do not overwrite `track.scrollLeft` from vertical progress. Structure `update()` so it only runs when pin is active:

```js
let pinActive = false
const update = () => {
  if (!pinActive || max <= 0) return
  // ... existing vertical→horizontal mapping
}
const layout = () => {
  // reset styles...
  pinActive = false
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const desktop = matchMedia('(min-width: 768px)').matches
  if (!desktop || reduceMotion) {
    track.toggleAttribute(
      'data-at-end',
      track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
    )
    return
  }
  // existing pin setup...
  pinActive = true
  update()
}
```

On mobile, listen to `track` `scroll` (passive) to toggle `data-at-end` for the fade mask:

```js
track.addEventListener(
  'scroll',
  () => {
    if (pinActive) return
    track.toggleAttribute(
      'data-at-end',
      track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
    )
  },
  { passive: true },
)
```

Update aria-label on the track to:  
`Hackathon timeline, swipe sideways for more dates`

- [ ] **Step 3: Manual verify in browser**

Run: `npm run dev`

- At ≤390px width: no tall empty runway under timeline; finger/trackpad horizontal swipe moves cards; snap works.
- At ≥768px: sticky pin + vertical scroll still advances the track.  
  Expected: matches spec success criteria for timeline modes.

- [ ] **Step 4: Commit**

```bash
git add src/features/hackathon/sections/Timeline.tsx
git commit -m "$(cat <<'EOF'
feat: use native swipe timeline on mobile, pin only on desktop

EOF
)"
```

---

### Task 3: Timeline swipe hint + progress dots

**Files:**

- Modify: `src/features/hackathon/sections/Timeline.tsx` (markup under `[data-stage]`, extend `timelineScript`)

**Interfaces:**

- Consumes: `nearestMilestoneIndex` rule (inline duplicate of center math); milestone count from DOM `[data-milestone]`
- Produces: `[data-timeline-hint]` hidden after first interaction; `[data-timeline-dots] button/span` active state

- [ ] **Step 1: Add hint + dots markup**

Inside `[data-stage]`, after the `<ol data-track>`, add (mobile-visible via CSS classes):

```tsx
<p
  data-timeline-hint
  className="mt-2 px-6 text-center text-sm text-ink/55 md:hidden"
>
  Swipe for dates
</p>
<div
  data-timeline-dots
  className="mt-3 flex justify-center gap-2 px-6 md:hidden"
  aria-hidden="true"
>
  {milestones.map((item) => (
    <span
      key={item.id}
      data-dot
      className="size-2 rounded-full bg-ink/20 data-[active]:bg-ink"
    />
  ))}
</div>
```

Use `data-active=""` attribute toggling (not React state) from the script so SSR stays static.

- [ ] **Step 2: Wire hint + dots in `timelineScript`**

After track setup:

```js
const hint = root.querySelector('[data-timeline-hint]')
const dots = root.querySelectorAll('[data-timeline-dots] [data-dot]')
const items = () => root.querySelectorAll('[data-milestone]')

const syncDots = () => {
  const list = items()
  const centers = []
  list.forEach((el) => {
    centers.push(el.offsetLeft + el.offsetWidth / 2)
  })
  const mid = track.scrollLeft + track.clientWidth / 2
  // mirrors nearestMilestoneIndex(mid, centers)
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(centers[i] - mid)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  dots.forEach((dot, i) => {
    if (i === best) dot.setAttribute('data-active', '')
    else dot.removeAttribute('data-active')
  })
}

const hideHint = () => {
  if (hint) hint.hidden = true
}

track.addEventListener(
  'scroll',
  () => {
    hideHint()
    if (!pinActive) syncDots()
  },
  { passive: true },
)
track.addEventListener('pointerdown', hideHint, { passive: true })

// call syncDots() at end of layout() when !pinActive; hide dots/hint relevance on desktop via CSS md:hidden
```

On desktop, hint/dots are `md:hidden` — no need to remove from DOM.

Ensure Tailwind sees `data-[active]:bg-ink` (attribute selector already used elsewhere as `data-[at-end]:...`).

- [ ] **Step 3: Manual verify**

- Mobile: hint visible initially; disappears after swipe; dots update as you snap.
- Desktop: hint/dots not visible; pin unchanged.  
  Expected: discoverability without cluttering desktop.

- [ ] **Step 4: Commit**

```bash
git add src/features/hackathon/sections/Timeline.tsx
git commit -m "$(cat <<'EOF'
feat: add timeline swipe hint and milestone dots on mobile

EOF
)"
```

---

### Task 4: Convergence mobile labels + SVG safety + thin progress

**Files:**

- Modify: `src/features/hackathon/sections/Convergence.astro` (styles ~L105–265)
- Modify only if needed: `src/app/convergence-motion.ts`

**Interfaces:**

- Consumes: existing `initConvergenceMotion` desktop/mobile branches
- Produces: 1-column labels on mobile; progress bar visible on mobile; no clipped nodes

- [ ] **Step 1: Stack labels and show progress on mobile**

In the `@media (max-width: 767px), (max-height: 620px)` block:

1. Change `.convergence-labels` to:

```css
.convergence-labels {
  grid-template-columns: 1fr;
  gap: 16px;
  text-align: left;
  max-width: 28rem;
  margin-inline: auto;
}
```

2. Bump readable type:

```css
.convergence-labels span {
  font-size: 20px;
}
.convergence-labels p {
  font-size: 13px;
}
```

3. **Remove** the rule that hides progress:

```css
.convergence-progress {
  display: none;
}
```

Replace with (keep thin bar):

```css
.convergence-progress {
  display: block;
  margin-top: 24px;
}
```

4. SVG safety on `.convergence-art` / `svg`:

```css
.convergence-art {
  overflow: visible;
  width: min(100%, 960px);
  padding-inline: 8px;
  box-sizing: border-box;
}
svg {
  overflow: visible;
}
```

- [ ] **Step 2: Check mobile scrub clipping**

Run `npm run dev`, resize to 390px, scroll Convergence. If Cloud/IoT/Network nodes clip off-screen mid-scrub, in `convergence-motion.ts` reduce mobile translate distances further (e.g. cloud `90` → `48`, network `-90` → `-48`, iot `-20` → `-12`). Only change the non-desktop branch values.

- [ ] **Step 3: Manual verify**

- Mobile: Cloud / IoT / Network stack vertically, readable; thin progress bar fills while scrolling; page has no horizontal overflow.
- Desktop: pin + side-by-side labels unchanged.  
  Expected: matches Convergence success criteria in the spec.

- [ ] **Step 4: Commit**

```bash
git add src/features/hackathon/sections/Convergence.astro src/app/convergence-motion.ts
git commit -m "$(cat <<'EOF'
fix: improve Convergence mobile layout and progress visibility

EOF
)"
```

---

### Task 5: Regression check + format

**Files:**

- Touch only if checks fail: files from Tasks 1–4

- [ ] **Step 1: Run unit tests**

Run: `npm test`  
Expected: all tests PASS including `timeline-scroll`

- [ ] **Step 2: Typecheck / lint targeted**

Run: `npm run typecheck`  
Run: `npx eslint src/features/hackathon/sections/Timeline.tsx src/features/hackathon/sections/Convergence.astro src/features/hackathon/timeline-scroll.ts src/app/convergence-motion.ts`  
Expected: no new errors

- [ ] **Step 3: Format touched files**

Run: `npx prettier --write src/features/hackathon/timeline-scroll.ts tests/timeline-scroll.test.ts src/features/hackathon/sections/Timeline.tsx src/features/hackathon/sections/Convergence.astro src/app/convergence-motion.ts docs/superpowers/specs/2026-10-28-mobile-scroll-ux-design.md docs/superpowers/plans/2026-10-28-mobile-scroll-ux.md`

- [ ] **Step 4: Visual pass at 1440 / 390 / 320**

Confirm: no horizontal page overflow; timeline swipe on mobile; pin on desktop; Convergence labels stacked on mobile.  
Expected: matches spec success criteria.

- [ ] **Step 5: Commit** (only if formatting/docs left uncommitted)

```bash
git add docs/superpowers/specs/2026-10-28-mobile-scroll-ux-design.md docs/superpowers/plans/2026-10-28-mobile-scroll-ux.md
git commit -m "$(cat <<'EOF'
docs: add mobile scroll UX spec and implementation plan

EOF
)"
```

---

## Spec coverage (self-review)

| Spec requirement                 | Task                     |
| -------------------------------- | ------------------------ |
| Mobile timeline no sticky runway | Task 2                   |
| Native swipe + snap              | Task 2                   |
| Peek ~1.15 cards                 | Task 2                   |
| Swipe hint + dots                | Task 3                   |
| Desktop pin unchanged            | Task 2                   |
| Convergence no pin mobile        | already; Task 4 verifies |
| Stacked labels                   | Task 4                   |
| Safe SVG / no clip               | Task 4                   |
| Thin progress bar mobile         | Task 4                   |
| Light overflow fixes             | Tasks 2–4                |
| reduced-motion skips pin         | Task 1–2                 |
| No new deps                      | all                      |

**Placeholder scan:** none.  
**Type consistency:** `shouldPinTimeline` / `nearestMilestoneIndex` names match tests and inline-script comments.
