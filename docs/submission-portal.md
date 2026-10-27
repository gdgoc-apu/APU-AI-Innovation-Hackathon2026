# Submission portal: implementation and hosting

## Stack and capacity

The public site and portal shell use Astro, TypeScript, React islands, and Tailwind. Supabase provides email authentication, PostgreSQL, and a private PDF bucket. The browser uses the publishable key; database row-level security is the authorization boundary. There is no custom application server or service-role key in this frontend.

For an event with 100–300 registered users, begin with a static host such as Cloudflare Pages, Netlify, or Vercel and one Supabase project. This is a sizing starting point, not a load-test guarantee. A simultaneous deadline rush, large decks, and shared campus IP addresses matter more than total registrations. Test the expected peak before announcing the portal. No Redis, Kubernetes, custom authentication server, or realtime subscriptions are needed for the current workflow.

## Implemented workflow

- `/portal/`: individual Google/email accounts, team creation and invite links, a shared roster and saved project, one leader-managed entry per team, private PDF up to 10 MB, and a locked final receipt.
- `/portal/review/`: the same authentication, organiser-only review, status filtering, pagination, PDF downloads, and a database-controlled submission window/deadline.
- `/portal/judge/`: authorised judge accounts can open submitted projects, download decks, and leave one private comment with an optional score (1–10) per project. Teams cannot read judge comments. Organisers can read all comments in review.
- Final entries cannot be edited or deleted by captains. Organisers can review entries but cannot modify a captain’s project through the frontend.
- Draft saves use a version check to detect stale tabs. Completed draft saves are retained if a later upload or final-submit step fails.
- Replacements create immutable PDF object paths; the old unlinked draft file is then removed. Final files cannot be overwritten. Failed or interrupted uploads may leave unlinked objects for an organiser to clean up after the event.
- Everyone uses their own account. Members can read their team's roster, saved project and linked pitch deck. Only the leader can edit, upload, or submit. Eligibility verification, judging scores, and automated email receipts are not included.

## 1. Create and configure Supabase

Create a project in the organisation that will own the event. Use a nearby region appropriate to your participants. Keep backups and database access under an organiser-controlled account.

For a **new, empty project**, review `supabase/schemas/portal.sql` and apply it once in the project's SQL editor. This is the desired schema/bootstrap source, not an idempotent migration. Do not paste it into an existing production database that already has these tables. For subsequent schema changes, use the Supabase CLI's current declarative-schema/migration workflow, review the generated SQL, and test before applying it.

The schema creates `portal_settings`, `portal_organizers`, `submissions`, and a private `pitch-decks` bucket. RLS is enabled on all new exposed tables. Supabase already manages `auth.users`, `storage.buckets`, and `storage.objects`; do not recreate them. Disable anonymous sign-ins and keep the private organiser list out of user-editable auth metadata.

### Enable individual team accounts

After `portal.sql` is installed, review and run **`supabase/schemas/teams.sql` once**, using the SQL Editor as the project owner. This is a transactional upgrade for the original portal, and is also required on a fresh project. Do not rerun `portal.sql` to upgrade. Subsequent changes should use reviewed declarative-schema diffs/migrations.

### Enable judging comments

After `teams.sql`, review and run **`supabase/schemas/judges.sql` once**. Then provision each judge by inserting their Auth user UUID:

```sql
insert into public.portal_judges (user_id) values ('JUDGE-USER-UUID');
```

Judges sign in at `/portal/judge/`. Do not put judge status in Auth user metadata; the `portal_judges` table is the authorization source.

The upgrade adds teams and membership, backfills one team for every existing submission owner, and preserves existing submission IDs, ownership, status, and file paths. Existing leaders start with the roster name “Team leader”; roster names are participant-entered display names, not verified identities. Team names are set on creation; leader transfer, renaming, removal by a leader, and team deletion are not implemented. Contact organisers to correct a locked roster or account issue. Team size/eligibility rules need confirmed event rules before enforcing limits.

1. Every participant signs in using their own Google/email account.
2. The leader creates a team and chooses their roster display name.
3. The leader generates a private invite link and shares it directly. Creating a replacement invalidates the old link. Links expire after seven days, are reusable for multiple teammates, and are bearer credentials: anyone holding a valid link who has no team can join.
4. Members sign in, enter their display name, and explicitly confirm joining. The link token uses a URL fragment, is removed from the address bar, and is stored only in browser session storage to survive OAuth navigation. It is never placed in the OAuth redirect URL. If browser storage is unavailable or a different browser is used, paste the link again after signing in.
5. Everyone can see the roster, saved project and linked PDF. The interface refreshes on request; it does not claim to show unsaved edits or realtime updates.
6. Members can leave before final submission and immediately lose database/file access. Leaders cannot leave. Team membership and invites lock on final submission. Add everyone before submitting.

Each account can belong to only one team. Team setup does not require the submission window to be open; project writes still require the server-controlled window and deadline. Roster changes lock when the leader submits. The existing `submissions.owner_id` is the leader's UUID, so one project per team remains enforced by its unique constraint.

Membership tables have no client write grants. Narrow authenticated RPCs perform atomic create/join/leave/invite operations, enforce one-team membership, and serialize roster changes against finalization. Their privileged implementation functions live in **`portal_private`**, with explicit caller checks and empty search paths. Public wrappers use `SECURITY INVOKER`. Do **not** expose `portal_private` in Data API settings; the private invite table has no client read grants. Run the Security Advisor and inspect all new function grants after applying the upgrade.

Test a leader, member, and unrelated participant through direct REST/Storage requests before launch: a member must be unable to edit/submit/upload or mint invites, an outsider must see neither the roster nor project/deck, leaving must revoke reads, rotated/expired invites must fail, and finalization must prevent joining/leaving. Local tests cover the SQL behavior; they do not replace testing on hosted Supabase.

Run Supabase's Security Advisor after applying the schema. Review API grants and storage policies. Do not add broad authenticated-user or public bucket policies that bypass this schema’s ownership rules.

The frontend's database contract is in `src/features/portal/types.ts`. Once the real project exists, generate Supabase TypeScript types from it and compare them with this contract when changing the schema. Keep SQL validation, track IDs, and frontend validation in sync.

## 2. Configure email authentication

### Google sign-in (primary)

The portal's **Continue with Google** button uses Supabase OAuth and the existing browser PKCE callback. No Google SDK, extra frontend package, or SMTP is needed for Google sign-in. Both portal routes use the same Supabase sessions and database policies.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), select or create an organiser-owned Google Cloud project. Configure branding with the hackathon name and a monitored support email.
2. Set the audience to External if participants outside your organisation must sign in. While the app is in Testing, add the accounts used for rehearsal as test users. Before launch, configure the appropriate production publishing status; do not assume a test-only app admits all participants.
3. Configure only basic identity scopes: `openid`, `email`, and `profile`. The portal does not need Drive, Gmail, or other Google API access.
4. Create an OAuth client with application type **Web application**. For local testing, add JavaScript origins `http://127.0.0.1:4321` and `http://localhost:4321`. Add your actual HTTPS website origin before deployment.
5. In **Authorized redirect URIs**, add the callback shown by your Supabase Google provider. For the current project it is:

   ```text
   https://stzsgfxgeryekdcctvtf.supabase.co/auth/v1/callback
   ```

   This is the hosted Supabase callback, even when the website runs locally. Do not use the separate local Supabase CLI callback unless you actually run that local backend.

6. In Supabase → Authentication → Sign In / Providers → Google, enable Google and enter the OAuth Client ID and Client Secret. Save them there; never add the client secret to `.env` public variables, frontend code, Git, or chat.
7. Configure Supabase's website return URLs listed below. These are different from Google's Supabase callback URI.
8. Rehearse sign-in from `/portal/` and `/portal/review/`, cancel at Google and check recovery, sign out and return, then verify the same account can access its saved draft. Use a consistent captain account; changing to a different email/account can create a different user with a separate entry.

Google provider configuration requires project-owner dashboard access. The public Supabase publishable key cannot configure OAuth credentials. See [Supabase's Google setup guide](https://supabase.com/docs/guides/auth/social-login/auth-google).

### Email fallback and return URLs

Enable email sign-in. Set Auth's Site URL to the public site's HTTPS origin. Add exact redirect URLs:

```text
https://YOUR-DOMAIN/portal/
https://YOUR-DOMAIN/portal/review/
https://YOUR-DOMAIN/portal/judge/
http://localhost:4321/portal/
http://localhost:4321/portal/judge/
http://localhost:4321/portal/review/
http://127.0.0.1:4321/portal/
http://127.0.0.1:4321/portal/review/
```

Use your actual production domain; remove local redirects from production when no longer needed. Install the branded `supabase/templates/sign-in.html` body for both Magic Link and Confirm signup using the instructions in `supabase/templates/README.md`. Keep its secure `{{ .ConfirmationURL }}` variable. PKCE is enabled: the link must be opened in the same browser/device where it was requested. The client exchanges the callback code and removes it from the address bar.

**Set up custom SMTP before inviting participants.** Supabase's built-in email delivery is restricted to project-team addresses and currently has a very small sending quota. Configure a sender such as Resend, Postmark, or another SMTP provider, verify the sending domain and DNS records, and test deliverability with actual participant email domains. Do not put SMTP credentials in this repository or in a `PUBLIC_` variable; they belong in Supabase Auth settings.

Review Auth rate limits for the expected sign-in burst. A university network can put many participants behind one IP. The UI's 60-second resend delay is only feedback; Supabase's server limits remain authoritative. If enabling Supabase CAPTCHA protection, implement its verification-token UI before enabling the setting; the current portal does not supply CAPTCHA tokens.

## 3. Configure the frontend

Copy `.env.example` to `.env` locally and supply:

```dotenv
PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR-PUBLISHABLE-KEY
```

These values are intended to be public. Never use a secret or `service_role` key. Add the same values in your hosting provider's build environment and rebuild the site; Astro embeds public environment variables during the build. If they are missing, the portal displays an unavailable/setup state and makes no auth or database requests.

```sh
npm ci
npm run test
npm run check
npm run build
npm run dev
```

## 4. Add organisers and open submissions

First sign in once so the organiser's Auth user exists. In Supabase, find that user's UUID in Authentication → Users. A database owner then adds it with a parameterized or carefully reviewed SQL statement:

```sql
insert into public.portal_organizers (user_id)
values ('REPLACE-WITH-AN-EXISTING-AUTH-USER-UUID');
```

Only a trusted database owner can grant this membership. Do not grant organiser access based on an email address typed into the interface or `user_metadata`.

The organiser can then sign in at `/portal/review/`, set the deadline in Malaysia time, and enable submissions. By default, submissions are closed, and no fake event deadline is supplied. A future deadline is required for the window to accept writes. The database clock, not a participant’s browser clock, decides whether a write is allowed.

## 5. Deploy

Deploy the Git repository to a static hosting provider. Use the Node version required by `package.json`, install with `npm ci`, build with `npm run build`, and publish `dist/`. All routes are pre-rendered; only the header and portal islands need browser JavaScript. No Astro server adapter is needed for this implementation. A static page being reachable does not expose private data: Supabase auth and RLS guard every data request.

Set both public Supabase environment variables, add the final domain to Auth's redirect allowlist, and rebuild after environment changes. Keep the organiser account, SMTP provider, database, DNS, and deployment under your event organisation's control.

## 6. Production rehearsal

Test with two captain accounts and one organiser on the actual Supabase project:

1. A real magic link arrives and opens in the requesting browser.
2. Captain A saves a draft, reloads, uploads a PDF, downloads it, and submits.
3. Captain B cannot select A's entry, download A's PDF, or alter A's entry through direct API requests.
4. A second stale tab gets a conflict rather than silently overwriting newer changes.
5. After final submission, edits, new deck uploads, file replacement, and deletion fail.
6. Closing the window or passing its deadline denies writes through direct API requests, not just disabled buttons.
7. An ordinary account cannot grant itself organiser rights or open the review data.
8. Organisers can paginate entries, download PDFs, and change the window.
9. Rehearse the expected sign-in and upload burst, including a shared campus IP. Confirm error rates, quota usage, and email deliverability.

A maximum of 300 decks at 10 MB each is about 3 GB before replacement files or downloads. Check the selected Supabase storage, bandwidth, database, email, and backup quotas rather than assuming a free plan covers the event. Monitor usage and leave headroom for the submission rush. Do not load-test third-party services without authority for the target project.

## Verification included in this repository

`npm run test` exercises frontend validation and runs the SQL schema against a local PostgreSQL engine (PGlite), with minimal mocks for Supabase-managed Auth and Storage tables. The SQL tests cover cross-captain isolation, organiser grants, owner immutability, final locking, server deadlines, private-file rules, and forbidden anonymous access. These tests do not replace a real Supabase Auth/Storage rehearsal; email delivery and Storage's HTTP size/MIME enforcement must still be verified in the target project.

## References

- [Supabase passwordless sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Custom SMTP and default-sender restrictions](https://supabase.com/docs/guides/auth/auth-smtp)
- [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [PKCE browser requirements](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Storage access controls](https://supabase.com/docs/guides/storage/security/access-control)

## Guided portal flow

The public navigation calls the portal **Team workspace**. Participants move through Sign in, Set up team, Prepare entry, and Submitted. Project and Team views stay mounted so switching views preserves unsaved form fields and selected files. Refreshing the team still warns before discarding unsaved work.

Email sign-in has a dedicated inbox confirmation with resend cooldown and change-email recovery. Team invites remain stored through sign-in and joining requires explicit confirmation. Final submission has an in-page review and explicit confirmation before locking the entry. The receipt and roster lock update without a full reload.

Browser regression coverage lives in `tests/portal-flow.browser.mjs`. Start the Astro dev server, then run `node tests/portal-flow.browser.mjs`; it defaults to `http://127.0.0.1:4322`. Set `PORTAL_TEST_URL` for another port, `PORTAL_TEST_BROWSER` for a Playwright channel (default `chrome`), and `PLAYWRIGHT_MODULE` if Playwright is supplied outside the repository. The test reads the public Supabase URL from the local environment and intercepts every request to that origin. It sends no real email and changes no live entries. Screenshots use illustrative test accounts. Live OAuth/provider configuration and email delivery require a separate account rehearsal.
