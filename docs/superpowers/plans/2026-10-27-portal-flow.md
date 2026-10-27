# Portal Flow Implementation Plan

**Goal:** Guide participants smoothly from sign-in to a confirmed team submission.

**Architecture:** Keep the existing Supabase client, workspace loader, team APIs, and database authorization. Add a static progress component, clear sign-in states, preserved Project/Team panels, and an inline final review.

**Tech Stack:** Astro, React, existing Supabase client, Playwright browser verification with intercepted backend responses.

**Spec:** docs/superpowers/specs/2026-10-27-portal-flow-design.md

## Tasks

- [x] Update portal naming and navigation in navigation.ts, Header.tsx, and portal/index.astro.
- [x] Implement sign-in, sent-email, resend, and recovery states in SignInForm.tsx.
- [x] Add PortalProgress.tsx and Project/Team views in SubmissionPortal.tsx; keep panels mounted.
- [x] Improve TeamSetup.tsx invitation context and display-name defaults.
- [x] Add final review and explicit confirmation in SubmissionForm.tsx; update the receipt in place and focus its heading.
- [x] Exercise the complete flow with mocked backend responses in tests/portal-flow.browser.mjs; inspect desktop/mobile screenshots.
- [x] Run targeted lint, formatting, validation tests, and Astro checks. Run the design detector on the changed UI files.

- [x] Refine unified sign-in/account creation, simplify the page introduction, add session-aware header labels, keep mobile account access visible, and verify menu keyboard/outside-click behaviour at 320px, 390px, and 768px.
