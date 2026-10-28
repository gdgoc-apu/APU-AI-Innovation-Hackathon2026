<p align="center">
  <img src="public/partners/nexconnect-2026.png" alt="NexConnect 2026: IoT, Cloud and Networking. Connect, innovate, transform." width="280" />
</p>

<h1 align="center">APU Cloud Innovation Hackathon 2026</h1>

<p align="center">
  <strong>NexConnect 2026</strong> — When Cloud, IoT, and Network Converge.<br />
  Organised by APU School of Technology, with GDGOC APU supporting event coordination.<br />
  Asia Pacific University, Kuala Lumpur · 26 Oct – 17 Nov 2026
</p>

Public event site, participant team workspace, and portal API for the hackathon. The site is Astro with React islands, TypeScript, and Tailwind CSS. The API is a NestJS service. Use Node.js 22.23.4 or newer and npm 9.6.5 or newer.

## Development

```sh
npm install
npm run dev
```

The site runs at `http://localhost:4321`. Copy `.env.example` to `.env` before working on sign-in, uploads, or submissions. Public Supabase values are safe in the frontend; never put a service-role or secret key in this repository.

## Verification

```sh
npm run format
npm run check
npm run test
npm run build
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Astro dev server |
| `npm run check` | Astro types, API types, ESLint, and Prettier |
| `npm run test` | Site and portal unit tests |
| `npm run test:api` | API tests (builds `api/` first) |
| `npm run build` | Type-check, then static `dist/` |
| `npm run build:api` | Compile the NestJS API |
| `npm run start:api` | Run the API from `.env` |
| `npm run email:preview` | Render the sign-in email locally |

`npm run typecheck` runs `astro check`. `npm run lint` checks TypeScript and React source. Prettier formats `.astro` files with `prettier-plugin-astro`. Commit `package-lock.json` after dependency changes made with `npm install`; use `npm ci` for a reproducible setup.

## Routes

| Path | Page |
| --- | --- |
| `/` | Landing page: theme, challenges, timeline, prizes, FAQ, registration |
| `/event/` | Schedule, participation rules, and FAQs |
| `/community/` | Speakers, mentors, judges, and partners |
| `/portal/` | Team workspace: sign-in, roster, and project submission |

Shared navigation, metadata, favicon links, and the footer live in `src/layouts/SiteLayout.astro`. The home page is static HTML. Add a `client:*` directive only on a component that needs browser interaction. The header uses `client:load` for the mobile menu and section tracking. FAQs use native `details` elements.

## Event content

Edit `src/features/hackathon/content.ts` for the name, date, venue, tracks, timeline, FAQs, prizes, and registration state. The RM6,000 prize pool is the sum of the five award amounts in that file.

Published milestones:

- Registration opens 26 October and closes 8 November 2026, 11:59 PM MYT
- Problem statement briefing and Gemini training: 3 November, 6:00–9:00 PM MYT
- Prototype submission deadline: 10 November 2026, 11:59 PM MYT
- Assessment: 11–14 November; top five announced 15 November

Registration is open and points at the official Google Form. Teams are 2–5 people, including the leader. Registering on the form and creating a workspace account are separate steps. Judging criteria are not published yet.

To change registration state, replace `event.registration`:

```ts
registration: {
  status: 'open',
  url: 'https://forms.gle/hUwwa6zvepqhT6fr6',
}
```

Upcoming and closed states use a `message` instead of a URL. The interface shows that message as information, not as a disabled button.

Confirmed people and sponsor details go in `src/features/hackathon/directory.ts`. Empty groups show an announcement state. Partner lockup order is NexConnect 2026, NTT DATA, Google Cloud, then GDGOC APU. Asset sources are recorded in [docs/partner-assets.md](docs/partner-assets.md).

The site favicon (`public/favicon.svg`) is the GDG on Campus chapter mark. PNG, ICO, and Apple touch icons are the browser and home-screen fallbacks. Update those together when the chapter symbol changes. The NexConnect mark above is the event logo at `public/partners/nexconnect-2026.png`.

## Submission portal

The workspace uses Supabase Auth and PostgreSQL, with pitch decks and resumes stored in S3. The API signs uploads, checks the caller’s own token, and holds no service-role key. Redis is only the finalisation queue.

Setup, schema order, SMTP, and organiser accounts are in [docs/submission-portal.md](docs/submission-portal.md). Launch checks are in [docs/launch-readiness.md](docs/launch-readiness.md).

- Participant UI: `src/features/portal/`, route `/portal/`
- API: `api/`
- Schema: `supabase/schemas/`
- Production compose file: `compose.yaml`

Organiser review and judging are a separate app (checked out at `../Judge-Portal`). It reads `GET /v1/me` to learn whether the account is an organiser, a judge, or both. Judges leave private comments and optional scores after `supabase/schemas/judges.sql` is applied.

Deploy the generated `dist/` folder after checks and the site build pass. The API is its own image; see `compose.yaml`.

## Project structure

- `src/pages/`: Astro routes. `index.astro` composes the home page.
- `src/layouts/`: document layout, metadata, favicon, and theme import.
- `src/app/`: navigation, Tailwind tokens, and shared motion.
- `src/features/hackathon/content.ts`: typed event content and registration URL.
- `src/features/hackathon/sections/`: one component per page section.
- `src/features/hackathon/directory.ts`: partners and community groups.
- `src/features/portal/`: team workspace UI.
- `src/components/layout/`: header, footer, and back-to-top.
- `src/components/brand/`: chapter mark and splash.
- `src/components/ui/`: shared sections, action links, and layout styles.
- `api/`: NestJS portal API.
- `astro.config.ts`: React integration, static output, and the Tailwind Vite plugin.

Keep interaction state inside the component that owns it. Use semantic HTML and accessible controls. Use explicit Tailwind class maps for style variants so every variant is included at build time.

Astro owns the HTML document and routing. There is no manual React root. `src/app/theme.css` holds Tailwind imports, design tokens, and shared accessibility defaults.

Shared UI components receive props and do not import feature content. Feature components own event-specific decisions. Header receives navigation items from the application; menu and section-tracking state stay local, with observer and listener cleanup. Prefer native links and disclosure elements before adding JavaScript. GSAP and ScrollTrigger live in `src/app/motion.ts` and do not hydrate the static sections. The entrance plays once per browser-tab visit; hash links and reduced-motion preferences bypass it.
