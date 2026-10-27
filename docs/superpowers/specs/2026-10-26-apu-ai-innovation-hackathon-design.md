# APU Cloud Innovation Hackathon 2026

## Goal

Create a polished, responsive, single-page hackathon website for GDGOC APU. The page should feel like a high-energy campus technology event, visually informed by the provided VHACK USM and Canva references without copying their branding or content.

## Audience and success criteria

The primary audience is APU students and prospective participants. The site succeeds when visitors can understand the event in under one minute, feel motivated to participate, and can find the registration action immediately.

## Design direction

- Theme: dark editorial event site with bright GDGOC-inspired accents.
- Palette: midnight navy background, electric cyan primary accent, acid lime and warm orange secondary accents, warm off-white text.
- Typography: condensed/display headline face paired with a readable sans-serif body face.
- Shape language: mostly squared panels with restrained rounding and capsule buttons reserved for actions.
- Motion: lightweight grid drift, floating geometric forms, reveal-on-scroll, and hover feedback; all animations respect `prefers-reduced-motion`.
- Avoid generic AI-purple gradients, stock dashboard patterns, and dense card grids.

## Page structure

1. Sticky navigation with event mark, anchor links, and registration button.
2. Hero with event title, concise pitch, date/location metadata, registration CTA, and an abstract AI/network visual.
3. Event facts strip: duration, team size, venue, and registration status.
4. Challenge tracks with three or four distinct themes.
5. Timeline covering registration, briefing, hacking, judging, and showcase.
6. Prizes section with a dominant first-prize treatment and supporting prize panels.
7. Why join section focused on mentors, workshops, community, and portfolio value.
8. FAQ accordion.
9. Final registration CTA and GDGOC APU footer.

## Content assumptions

- Event name: APU Cloud Innovation Hackathon 2026.
- Organizer: GDGOC APU.
- Registration CTA uses a replaceable placeholder URL until the real form is supplied.
- Dates, venue, prize amounts, and track wording are clearly marked as editable event content in the source.

## Technical approach

- Use the existing project structure if present; otherwise build a small Vite React site in the repository.
- Keep the page frontend-only and dependency-light.
- Use semantic HTML, keyboard-accessible interactions, visible focus states, responsive layout, and reduced-motion fallbacks.
- Keep content in structured arrays so event details can be updated without rewriting layout markup.

## Verification

- Run the project’s available build or test command.
- Open the page in a browser at desktop and mobile widths.
- Check registration links, anchor navigation, accordion behavior, contrast, overflow, and responsive stacking.
