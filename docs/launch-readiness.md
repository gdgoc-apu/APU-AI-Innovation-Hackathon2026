# Launch readiness and participant rehearsal

## Implemented

- Outdated pre-registration wording removed; registration is open.
- Team-size rule published as 2–5 members, including the leader. Portal team setup and roster explain the rule. This change publishes guidance; it does not add a database membership-limit migration.
- Judging criteria explicitly marked as coming soon, per the organiser.
- Existing project/PDF requirements published on Event and FAQ pages.
- Registration and account creation are distinct; Event provides direct next steps.
- Discord support available on FAQ, sign-in, submission, and error states.
- Community page displays the real social/Discord links and only populated directory groups.
- Public submission milestone uses a shared deadline constant. Organiser review identifies a different saved deadline and can fill the published value. Saving remains an explicit organiser action.

## Automated evidence

Astro diagnostics, scoped ESLint/Prettier, and portal validation tests. Browser regression uses intercepted Supabase responses, including new/returning sessions, email errors and callback recovery, invitations, draft retention, invalid PDF rejection and upload, final review, submission lock, organiser access and deadline save, mobile navigation, and public Event/Community layout.

## Owner actions before launch

1. Confirm eligibility and publish it once settled. The registration form requires Google sign-in; no private form content was inferred.
2. Paste docs/registration-confirmation-message.md into the Google Form confirmation settings, including the production website link when known.
3. In organiser review, confirm the saved deadline matches 13 November 2026 at 12:00 PM (noon) MYT and the intended submission-window switch. The live database has not been changed by these repository edits.
4. Run the following with real test accounts on desktop and a phone. Automated mocks do not prove live Google OAuth, email delivery, storage policies, or configured project settings.

| Rehearsal                         | Expected result                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| New participant: Google and email | Account access returns to the workspace; email arrives and opens in the requesting browser |
| Returning participant             | Existing team and saved project load                                                       |
| Leader invitation and member join | Each member explicitly joins the intended team                                             |
| Expired or used email link        | Clear recovery route and Discord support                                                   |
| Valid/invalid PDF                 | Invalid files rejected; valid upload can be downloaded by the team                         |
| Draft save and return             | Saved text/PDF retained; unsaved edits survive switching views                             |
| Final confirmation                | Receipt appears and project/team editing locks                                             |
| Unauthorised organiser route      | No organiser controls exposed; participant return link works                               |
| Deadline                          | Public schedule and live enforced cutoff agree in MYT                                      |
