# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

APU (Asia Pacific University, Kuala Lumpur) students deciding whether to take part in the APU Cloud Innovation Hackathon 2026. Their job on the site is to understand what the event is, what it asks of them, and when things happen, then register.

## Product Purpose

The public website for the APU Cloud Innovation Hackathon 2026, organised by APU School of Technology, with event coordination and execution supported by GDGOC APU (Google Developer Groups on Campus). It explains the event, its tracks, its schedule, its rules and its people, and sends students to registration. Success means students register.

## Positioning

A Google- and Gemini-powered hackathon: APU School of Technology organises it, with GDGOC APU supporting execution, the schedule includes problem-statement briefing and Gemini training, and the event sits inside the Google developer ecosystem. Theme line: "When Cloud, IoT, and Network Converge".

## Operating Context

- Routes: `/` (landing page), `/event/` (timeline, participation rules, FAQs) and `/community/` (speakers, mentors, judges, partners).
- Tracks: Smart Campus & Student Experience; Intelligent Automation & Digital Transformation; Data-Driven Research & Intelligent Decision Making.
- Milestones: registration open, briefing & Gemini training, registration closed, prototype submission deadline, submission assessment, Top 5 announcement.
- All event content lives in `src/features/hackathon/content.ts`; people and partners live in `src/features/hackathon/directory.ts`.

## Capabilities and Constraints

- Static site built with Astro, React islands, TypeScript and Tailwind CSS v4. There is no backend.
- Registration happens only through an external form link set in `event.registration`. Until it's set, the site shows an "upcoming" message.
- Only components that need interactivity are hydrated (the header uses `client:load`). FAQs use native `details` elements.

## Brand Commitments

- Main organiser: APU School of Technology. GDGOC APU supports event coordination and execution.
- Google brand colours are binding: blue `#4285F4`, red `#EA4335`, yellow `#FBBC05`, green `#34A853`.
- The master brand asset is `public/favicon.svg`, with PNG, ICO and Apple touch-icon fallbacks that must be updated together.

## Evidence on Hand

- Event name, organiser, theme line, tracks and milestone list are in `content.ts`.
- There are no confirmed prizes, sponsors, speakers, mentors, judges or testimonials. Never invent these. Show honest "to be announced" states until approved details are added to `directory.ts`.

## Product Principles

1. Registration is the goal: every page should leave a student clear on what to do next.
2. Honest over impressive: show only approved facts and use plain "to be announced" states for everything else.
3. Show the Google ecosystem: the Gemini/Google connection is the event's differentiator, so make it visible.
4. Keep it static and light: ship JavaScript only where interaction needs it.
