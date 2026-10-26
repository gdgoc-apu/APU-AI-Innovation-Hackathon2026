# Submission portal: implementation and hosting

## Stack and capacity

The public site and portal shell use Astro, TypeScript, React islands, and Tailwind. Supabase provides email authentication, PostgreSQL, and a private PDF bucket. The browser uses the publishable key; database row-level security is the authorization boundary. There is no custom application server or service-role key in this frontend.

For an event with 100–300 registered users, begin with a static host such as Cloudflare Pages, Netlify, or Vercel and one Supabase project. This is a sizing starting point, not a load-test guarantee. A simultaneous deadline rush, large decks, and shared campus IP addresses matter more than total registrations. Test the expected peak before announcing the portal. No Redis, Kubernetes, custom authentication server, or realtime subscriptions are needed for the current workflow.

## Implemented workflow

- `/portal/`: Google sign-in with email magic-link fallback, one entry per captain account, incomplete drafts, project fields, a private PDF up to 10 MB, a final confirmation, and a locked submission receipt.
- `/portal/review/`: the same authentication, organiser-only review, status filtering, pagination, PDF downloads, and a database-controlled submission window/deadline.
- Final entries cannot be edited or deleted by captains. Organisers can review entries but cannot modify a captain’s project through the frontend.
- Draft saves use a version check to detect stale tabs. Completed draft saves are retained if a later upload or final-submit step fails.
- Replacements create immutable PDF object paths; the old unlinked draft file is then removed. Final files cannot be overwritten. Failed or interrupted uploads may leave unlinked objects for an organiser to clean up after the event.
- Team collaboration/invitations, eligibility verification, judging scores, and automated email receipts are not included. The account email belongs to the captain; team members do not get independent edit access.

## 1. Create and configure Supabase

Create a project in the organisation that will own the event. Use a nearby region appropriate to your participants. Keep backups and database access under an organiser-controlled account.

For a **new, empty project**, review `supabase/schemas/portal.sql` and apply it once in the project's SQL editor. This is the desired schema/bootstrap source, not an idempotent migration. Do not paste it into an existing production database that already has these tables. For subsequent schema changes, use the Supabase CLI's current declarative-schema/migration workflow, review the generated SQL, and test before applying it.

The schema creates `portal_settings`, `portal_organizers`, `submissions`, and a private `pitch-decks` bucket. RLS is enabled on all new exposed tables. Supabase already manages `auth.users`, `storage.buckets`, and `storage.objects`; do not recreate them. Disable anonymous sign-ins and keep the private organiser list out of user-editable auth metadata.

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
http://localhost:4321/portal/
http://localhost:4321/portal/review/
http://127.0.0.1:4321/portal/
http://127.0.0.1:4321/portal/review/
```

Use your actual production domain; remove local redirects from production when no longer needed. Keep the normal Supabase magic-link template using `{{ .ConfirmationURL }}`. PKCE is enabled: the link must be opened in the same browser/device where it was requested. The client exchanges the callback code and removes it from the address bar.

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
