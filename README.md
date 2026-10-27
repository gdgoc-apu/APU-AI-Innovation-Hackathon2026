<p align="center">
  <img src="public/favicon.svg" alt="GDG on Campus Asia Pacific University" width="96" height="96" />
</p>

# APU Cloud Innovation Hackathon 2026

Astro + React + TypeScript + Tailwind CSS, managed with npm. Use Node.js 22.23.4 or newer and npm 9.6.5 or newer.

## Development

```sh
npm install
npm run dev
```

## Verification

```sh
npm run format
npm run check
npm run test
npm run build
```

## Project structure

- `src/pages/`: Astro routes. `index.astro` composes the home page.
- `src/layouts/`: shared Astro document layout, metadata, favicon, and theme import.
- `src/app/`: navigation configuration and Tailwind theme tokens.
- `src/features/hackathon/content.ts`: typed event content and registration URL.
- `src/features/hackathon/sections/`: one component per page section.
- `src/components/layout/`: navigation and footer.
- `src/features/hackathon/components/`: event registration and artwork.
- `src/components/ui/`: feature-independent sections, action links, and layout styles.
- `astro.config.ts`: React integration, static output, and Tailwind Vite plugin.

Keep interaction state inside the component that owns it. Use semantic HTML and accessible controls. Use explicit Tailwind class maps for style variants so every variant is included at build time.

Astro owns the HTML document and routing; there is no manual React root or standalone Vite entry page. `src/app/theme.css` contains Tailwind imports, design tokens, and shared accessibility defaults. Page styling uses Tailwind utilities.

## Static pages and React islands

The home page is generated as HTML at build time. Existing React section components render on the server without shipping their component JavaScript to the browser. The header uses `client:load` because its mobile menu and section tracking need React in the browser. FAQs use native `details` elements and need no client-side framework code.

For a new public page, add a `.astro` route under `src/pages/` and reuse `SiteLayout.astro`. Add a `client:*` directive only to a component that needs client-side interaction. Avoid hydrating the entire page.

Public routes are `/` (event landing page), `/event/` (schedule, participation rules, FAQs), and `/community/` (speakers, mentors, judges, partners). Shared navigation, metadata, favicon links, and footer live in `SiteLayout.astro`. Approved people and sponsor details can be added in `src/features/hackathon/directory.ts`; empty groups show honest announcement states.

The SVG favicon is the master asset in `public/favicon.svg`. PNG, ICO, and Apple touch icons provide browser and home-screen fallbacks. Update all variants together when changing the brand symbol.

`npm run typecheck` runs `astro check` for both Astro and TypeScript components. `npm run lint` checks TypeScript and React source. Prettier formats `.astro` files using `prettier-plugin-astro`. The build runs Astro's type checks before generating `dist/`.

## Event updates

Edit `src/features/hackathon/content.ts` to update the date, venue, tracks, timeline, FAQs, prizes, and registration state. The RM6,000 prize pool is calculated from the five award amounts in that file. Dates and eligibility are unconfirmed. Replace these with approved event details before publishing.

To enable registration, replace `event.registration` with:

```ts
registration: {
  status: 'open',
  url: 'https://your-real-registration-form.example',
}
```

Upcoming and closed states require a message instead of a URL. The interface displays these as information rather than inactive buttons.

## Component boundaries

- Shared UI components receive props and do not import feature content.
- Feature components own event-specific decisions and compose shared UI.
- Header receives navigation items from the application. Menu and section-tracking state stay local to Header, with observer and listener cleanup.
- Use native links and disclosure elements before adding JavaScript or a UI library.
- Extract a component when it has a distinct responsibility or repeated use. Keep single-use markup inline rather than creating generic configuration renderers.
- GSAP and ScrollTrigger provide the shared motion layer in `src/app/motion.ts` without hydrating the static sections. The entrance plays once per browser-tab visit using session storage; hash links and reduced-motion preferences bypass it. Skip intro, Escape, and a 3.5-second fallback keep entry immediate when needed. Supporting motion covers challenge cards, timeline connections, the mobile menu, and FAQ answers.

Use npm to manage dependencies. Commit `package-lock.json` after dependency changes made with `npm install`; use `npm ci` for reproducible setup.

The submission portal uses Supabase Auth, PostgreSQL, and private Storage. See [submission portal setup and hosting](docs/submission-portal.md) before enabling it. Add your public project configuration from `.env.example`, apply the reviewed schema to a fresh Supabase project, configure custom SMTP, and provision organiser accounts. No secret/service-role key belongs in this frontend.

Portal source lives in `src/features/portal/` and has one route, `/portal/`. Organiser review and judging are a separate app in its own repository (checked out at `../Judge-Portal`); it reads `GET /v1/me` to learn whether the account is an organiser, a judge, or both. Judges leave private comments and optional scores on submitted projects after `supabase/schemas/judges.sql` is applied. Supabase configuration is required for live authentication and saved submissions. Deploy the generated `dist/` folder after checks and build pass.
