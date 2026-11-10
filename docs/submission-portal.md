# Submission portal: implementation and hosting

## Stack and capacity

There are **two deployables**, and it matters which one owns which rule.

1. **The site** — Astro, TypeScript, React islands, Tailwind. Static output; no server adapter. It renders pages and calls the API.
2. **The API** — a NestJS service (`api/`) compiled with `tsc` and run with Node. It validates input, signs file uploads and downloads, runs the finalisation queue, and forwards the caller's own Supabase token on every database call.
3. **The judging workspace** — a separate React app in its own repository, with its own `package.json`, build, and deploy target. It owns no data and talks only to the API. See "Judging workspace" below.

Supabase provides email authentication, PostgreSQL, and row-level security. Object bytes live in S3, not Supabase Storage: the API hands the browser a short-lived presigned URL and S3 stores the file. Redis holds the finalisation queue only; it is not a database and nothing event-critical survives without it.

**The authorisation story, stated honestly.** Postgres rows are protected by row-level security, and the API deliberately holds no `service_role` key, so every row read or written is filtered by policies that actually run in production. Object bytes are the exception: the browser uploads straight to S3 with a presigned URL, so S3 trusts the signature rather than the caller's token. That means the API is the only _used_ path for files, not the only _possible_ one — anyone can still call PostgREST directly with a participant token and will be limited by RLS. Do not claim the direct path is closed; claim, correctly, that it is governed by the same policies and that the product never relies on it.

For an event with 100–300 registered users, begin with a static host such as Cloudflare Pages, Netlify, or Vercel, one Supabase project, one small API instance, one S3 bucket set, and one Redis instance. This is a sizing starting point, not a load-test guarantee. A simultaneous deadline rush, large decks, and shared campus IP addresses matter more than total registrations. Test the expected peak before announcing the portal.

## Implemented workflow

- `/portal/`: individual Google/email accounts, team creation and invite links, a shared roster and saved project, one leader-managed entry per team, private PDF up to 10 MB, and a locked final receipt.
- Organiser review lives in the **staff app** described below, not on this site: entries with status filtering, search and pagination, PDF downloads, the notes and scores staff leave on each entry, two CSV exports, and a database-controlled submission window/deadline.
- The staff app is its own repository and deployable. It asks the API which roles the signed-in account holds (`GET /v1/me`, answered from `portal_organizers` and `portal_judges`), then shows the organiser surface, the judging surface, or both. Authorised judge accounts open submitted projects, download decks, and leave one note with an optional score (1–10, kept to two decimals) per project. Organisers read every note and write one of their own, scored the same way, from the entry they are reviewing. Teams cannot read any of it.
- Final entries cannot be edited or deleted by captains. Organisers can review entries but cannot modify a captain’s project through the frontend.
- Draft saves use a version check to detect stale tabs. Completed draft saves are retained if a later upload or final-submit step fails.
- Replacements create immutable PDF object paths; the old unlinked draft file is then removed. Final files cannot be overwritten. Failed or interrupted uploads may leave unlinked objects for an organiser to clean up after the event.
- Everyone uses their own account. Members can read their team's roster, saved project and linked pitch deck. Only the leader can edit, upload, or submit. Eligibility verification, judging scores, and automated email receipts are not included.

## Judging workspace (separate repository)

The judging screens are deployed separately so a judging change can never break the participant portal, and so the judging surface can be handed to a panel on its own schedule.

- Build it with `npm install && npm run build` in that repository, then publish its `dist/`. It is a plain Vite app; no server adapter.
- It needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_PORTAL_API_URL`. Judges open it at its own address; the participant portal does not link to it.
- The API's `FRONTEND_ORIGIN` is a **comma-separated allow list**. Add the judging app's origin to it, or the browser will refuse the calls.
- Add the judging app's origin to Supabase Auth's redirect allow list, or sign-in links return to the wrong place.
- Judge authority still comes only from `portal_judges`. Being able to load the app grants nothing.

Deck downloads are authorised by the API: a judge may read a deck only when a **submitted** entry references that exact key, so the check is "is this a submitted deck" rather than "is this person a judge". Resumes are never readable by judges.

The app carries a copy of the judging contract (`src/lib/contract.ts` in that repository) because it cannot import from this one. `tests/judge-app-contract.test.ts` here compares that copy against the API source when the app is checked out next to this repository, and skips those comparisons otherwise. Change the API, then change the copy until the test passes again.

## 1. Create and configure Supabase

Create a project in the organisation that will own the event. Use a nearby region appropriate to your participants. Keep backups and database access under an organiser-controlled account.

Apply the schema files **once each, in this order**: `portal.sql` → `profiles.sql` → `teams.sql` → `admin.sql` → `judges.sql` → `s3-files.sql` → `score-precision.sql` → `upload-names.sql` → `institutions.sql` → `team-institution.sql` → `participant-email.sql` → `roster-filters.sql` → `roster-member-page.sql` → `shortlist.sql`. A project that already has the earlier captain-only team tables runs **`teams-upgrade.sql`** in the `teams.sql` slot instead — never both. The order is not cosmetic: later files add policies and replace guards created by earlier ones, and `s3-files.sql` must come last among the storage files because it removes the Storage policies that `teams.sql` and `judges.sql` create.

For a **new, empty project**, review `supabase/schemas/portal.sql` and apply it once in the project's SQL editor. This is the desired schema/bootstrap source, not an idempotent migration. Do not paste it into an existing production database that already has these tables. For subsequent schema changes, use the Supabase CLI's current declarative-schema/migration workflow, review the generated SQL, and test before applying it.

The schema creates `portal_settings`, `portal_organizers`, `submissions`, and a private `pitch-decks` bucket. RLS is enabled on all new exposed tables. Supabase already manages `auth.users`, `storage.buckets`, and `storage.objects`; do not recreate them. Disable anonymous sign-ins and keep the private organiser list out of user-editable auth metadata.

### Enable participant details and resumes

After `portal.sql`, review and run **`supabase/schemas/profiles.sql` once**. It adds `portal_profiles` — one row per person, holding the name, university, course, year, WhatsApp number and consent timestamp — plus a private `resumes` bucket and the policies that keep a resume visible only to its owner and to organisers.

Profile writes are the one place where the client writes rows directly (guarded by RLS `with_check`), because saving one's own details carries no cross-row rule. Everything with a cross-row rule — creating, joining, leaving, locking a roster — stays inside database functions.

### Enable individual team accounts

After `portal.sql` and `profiles.sql`, review and run **`supabase/schemas/teams.sql` once** on a fresh project, using the SQL Editor as the project owner. A project that already has the captain-only team tables — `portal_team_members` carrying a `display_name` column — runs **`supabase/schemas/teams-upgrade.sql` once** instead. Both files leave the same end state, and both are required before `judges.sql`.

One file is not interchangeable with the other: `teams.sql` creates its tables outright, so running it over the older tables fails with `relation "portal_teams" already exists`, and running either file a second time fails the same way. Because membership now requires a profile, `teams-upgrade.sql` deletes membership rows whose account has no `portal_profiles` row, and any team left without members; those people re-register through the details step. Do not rerun `portal.sql` to upgrade. Subsequent changes should use reviewed declarative-schema diffs/migrations.

### Enable the institution catalogue

After `profiles.sql` and `teams.sql`, review and run **`supabase/schemas/institutions.sql` once**. It adds `portal_institutions` — the single list of institutions the details step offers — seeded from the Education Malaysia directory (educationmalaysia.gov.my, captured 2026-10-28) plus the MOHE register extracts, covering public and private universities, university colleges, foreign branch campuses, polytechnics, community and vocational colleges and the agency-run training institutes — 895 names. Names carry the register's abbreviation in parentheses where one exists, are stored with entities decoded, and are de-duplicated on case and spacing, so the same institution cannot appear twice under two spellings. An institution the register lists only under its Malay name resolves to the row already in the list rather than being added twice.

The file then points `portal_profiles.university` at the catalogue by name. Registrations captured while that field was free text are not dropped: every distinct stored value joins the catalogue first, and the host institution's earlier spellings resolve to the seeded name. A profile carrying an institution that is not listed is refused from then on.

Participants pick from the list through the searchable field in the details step, which reads it from `GET /v1/institutions`. A name the list is missing can be added from that field through `POST /v1/institutions`, which records who added it; the database function returns the existing entry when the new spelling only differs by case or spacing, and participants can never rename or delete. The judging workspace reads the same endpoint, so the list has one definition and two consumers. The API keeps the list in Redis under one key for ten minutes, because every signed-in participant reads the same rows; adding a name drops that key, so the entry is offered by the next read, including the catalogue check behind a profile save. Without Redis the endpoint reads the database as it did before. Apply this file on its own transaction: it seeds, adopts the historical values and adds the reference in one step, so a half-applied run would leave profiles without a matching row.

### Keep each team to one institution

Then run **`supabase/schemas/team-institution.sql` once**, on either install path, after `institutions.sql`. It replaces two functions rather than editing the files that declare them, so a project that already ran `teams.sql` or `teams-upgrade.sql` gains the rule by running this file alone and the rule is stated once instead of in both.

A team is anchored to its leader's institution: the invite preview now reports that institution, and `portal_join_team` refuses a member from anywhere else with code `23514`, naming both institutions. A refusal changes nothing — the roster is untouched and the invite still joins the right person. Rosters that were already mixed are left alone, because the rule applies to new joins only.

The reverse also holds, because profile writes go straight from the browser: a trigger on `portal_profiles` refuses an institution change while the owner is on a team (code `23514`, "Leave your team before changing your institution."). Every other detail stays editable, and the details step shows the institution read-only with that reason. Organisers are exempt, so a correction still goes through the staff app and is written to the audit trail; both the trigger and `assert_organiser` ask the single `portal_private.is_organiser()` predicate. `/v1/session` reports `onTeam` so the form knows whether to lock without a second request.

### Enable organiser administration

After `teams.sql`, review and run **`supabase/schemas/admin.sql` once**. It adds `portal_admin_actions` — one append-only row per organiser change — and the functions the staff app's Participants panel calls: one roster read that groups, filters and pages by team, plus writes that edit or remove a registration, create, rename and delete a team, move people between teams, hand a team to another member, and discard a draft entry.

The roster read runs as the caller, so row-level security stays the boundary and a participant calling it sees only their own rows. Every write is a `SECURITY DEFINER` function that re-checks `portal_organizers` itself before touching anything, so the API layer is a convenience rather than the guard. A refused write carries its reason before the colon of its message (`submitted_entry: …`), which the API turns into a 404, 409 or 422.

Organiser edits never change a submission's owner: an entry belongs to the participant who created it, by trigger and by its deck path. Renaming a team whose entry is submitted is allowed because judging reads the team's name from `portal_teams`; deleting that team, or handing it over, is refused.

Then run **`supabase/schemas/participant-email.sql` once**, after `admin.sql`. It restates the roster read and its search with each member's address added, so the Participants panel shows the address an account signed in with. Addresses live in `auth.users`, which no caller may read, so one `SECURITY DEFINER` helper fetches a single address and answers only for a profile row the caller could already read: their own, or anybody's once they organise. A teammate's address stays empty for a participant.

Then run **`supabase/schemas/roster-filters.sql` once**, after `participant-email.sql`. It restates the roster read with the filters the Participants panel offers: team membership, a team size range, leaders only, entry status and problem statement. Each composes with the search by AND, and a value outside its vocabulary behaves like the default, so a stale client narrows nothing rather than failing. The file drops the previous four-argument function, which is what makes a missed apply obvious: callers stop resolving instead of silently ignoring filters. Team size counts real members, so a leaders-only request still reports each team's full size.

Then run **`supabase/schemas/roster-member-page.sql` once**, after `roster-filters.sql`. It restates the same roster read with `p_member_offset` added, because a team is returned whole but the teamless group can be larger than one page. `p_member_limit` people are read from `p_member_offset` on, so a caller that wants the whole group pages it instead of taking its first 25. The file drops the ten-argument function, so a missed apply is callers failing to resolve rather than quietly getting page one forever. Nothing changes for a caller that leaves the offset out: it is 0 by default.

Last, run **`supabase/schemas/shortlist.sql` once**. It adds the judging shortlist (`submission_shortlist`), the two auto-shortlist settings on `portal_settings`, the one function that defines an entry's staff, judge and organiser score, the triggers that keep the automatic rows in line with the rule, and the ranked read the staff app renders as the Top 5. Organisers shortlist by hand; judges read the shortlist and may not write it; participants read nothing from it. The scores it defines are the points an entry has collected divided by the staff who could score it: every judge for the judge score, every organiser for the organiser score, and every distinct staff account for the staff score. A review not yet written therefore counts as zero, and an entry reaches 10 only when every staff member scores it 10. It depends on `judges.sql` for the comment table and `score-precision.sql` for a two-decimal score, so it must come after both.

### Enable judging comments

After `teams.sql`, review and run **`supabase/schemas/judges.sql` once**. Then provision each judge by inserting their Auth user UUID:

```sql
insert into public.portal_judges (user_id) values ('JUDGE-USER-UUID');
```

Judges and organisers sign in to the staff app, which is a separate repository and not part of this site. Do not put judge status in Auth user metadata; the `portal_judges` and `portal_organizers` tables are the authorization source, and the app reads them through `GET /v1/me`.

### Retire Supabase Storage

Finally, review and run **`supabase/schemas/s3-files.sql` once**. It drops every Storage policy created earlier, and removes the deck-existence check from the submission guard (S3 objects never appear in `storage.objects`). It adds no columns: the optional demo video link lives in the existing `demo_url` column.

It cannot delete the buckets: Supabase refuses direct deletes from `storage.objects` and `storage.buckets` (`42501 Direct deletion from storage tables is not allowed`), so empty and delete both buckets in the dashboard under Storage. Do this as part of the switch — while the buckets still hold files, every `deck_path` and `resume_path` in the database points at a file the portal can no longer reach, so re-upload anything worth keeping first.

Then run **`supabase/schemas/score-precision.sql` once**, after `judges.sql`. It widens `submission_comments.score` from a whole number to two decimals, keeping the existing 1–10 check in force. Running it after `judges.sql` matters because that file creates the column.

Then run **`supabase/schemas/upload-names.sql` once**. Uploads keep the file's own name inside the object key, so `deck_path` and `resume_path` may carry a readable tail after the identifier; this file widens both checks to allow it. Keys stored before it stay valid, and `uploads/info` reports no name for them.

Run it only after the API is configured with its S3 buckets. Running it earlier leaves uploads with nowhere to go; running it later leaves two working file paths.

The upgrade adds teams and membership, backfills one team for every existing submission owner, and preserves existing submission IDs, ownership, status, and file paths. Roster names come from each participant's own details, which the portal stores but does not verify. Participants cannot rename a team, move its leader or delete it themselves; organisers do that from the staff app's Participants panel, which also records each change in `portal_admin_actions`. Team size is enforced when an entry is finalised and when an organiser adds a member, not by a database limit; eligibility rules still need confirmed event rules before enforcing more.

1. Every participant signs in using their own Google/email account.
2. The leader creates a team and chooses the problem statement it enters.
3. The leader generates a private invite link and shares it directly. Creating a replacement invalidates the old link. Links expire after seven days, are reusable for multiple teammates, and are bearer credentials: anyone holding a valid link who has no team can join.
4. Members sign in, add their own details, and explicitly confirm joining. The link token uses a URL fragment, is removed from the address bar, and is stored only in browser session storage to survive OAuth navigation. It is never placed in the OAuth redirect URL. If browser storage is unavailable or a different browser is used, paste the link again after signing in.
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
8. Rehearse sign-in from `/portal/`, cancel at Google and check recovery, sign out and return, then verify the same account can access its saved draft. Use a consistent captain account; changing to a different email/account can create a different user with a separate entry. Rehearse the staff app from its own origin separately.

Google provider configuration requires project-owner dashboard access. The public Supabase publishable key cannot configure OAuth credentials. See [Supabase's Google setup guide](https://supabase.com/docs/guides/auth/social-login/auth-google).

### Email fallback and return URLs

Enable email sign-in. Set Auth's Site URL to the public site's HTTPS origin. Add exact redirect URLs:

```text
https://YOUR-DOMAIN/portal/
http://localhost:4321/portal/
http://127.0.0.1:4321/portal/
https://STAFF-APP-DOMAIN/
http://localhost:5173/
```

The staff app is a separate origin, so it needs two things beyond this list: its origin in Supabase's redirect allowlist above, and its origin in the API's `FRONTEND_ORIGIN` so its requests pass CORS. Local development serves it on `http://localhost:5173`.

Use your actual production domain; remove local redirects from production when no longer needed. The branded `supabase/templates/sign-in.html` body is rendered by the API, not pasted into the dashboard: enable the Send Email Hook as described in `supabase/templates/README.md` so both Magic Link and Confirm signup send it. PKCE is enabled: the link must be opened in the same browser/device where it was requested. The client exchanges the callback code and removes it from the address bar.

**Enable the Send Email Hook before inviting participants.** Supabase's built-in email delivery is restricted to project-team addresses and currently has a very small sending quota, so the project hands authentication email to the API (`POST /v1/hooks/send-email`). Configure a Mailgun sending domain and DNS records, set `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, and `MAILGUN_FROM` on the API, and test deliverability with actual participant email domains. Enabling the hook replaces the built-in sender, so the dashboard's custom SMTP settings no longer need to be configured; disabling the Email provider still disables email sign-in entirely. Do not put provider credentials in this repository or in a `PUBLIC_` variable. The provider plan's daily sending cap replaces Supabase's built-in sender quota as the ceiling on delivered email; Auth's own rate limits on email requests still apply on top of it.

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

The organiser can then sign in to the staff app, set the deadline in Malaysia time, and enable submissions. By default, submissions are closed, and no fake event deadline is supplied. A future deadline is required for the window to accept writes. The database clock, not a participant’s browser clock, decides whether a write is allowed.

## 5. Deploy

Deploy the Git repository to a static hosting provider. Use the Node version required by `package.json`, install with `npm ci`, build with `npm run build`, and publish `dist/`. All routes are pre-rendered; only the header and portal islands need browser JavaScript. No Astro server adapter is needed for this implementation. A static page being reachable does not expose private data: Supabase auth and RLS guard every data request.

The API is a second deployable. Build it with `npm run build:api` and start it with `npm run start:api`, or run the Dockerfile in `api/`. It needs the server-only variables documented in `.env.example`: the same `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` the site uses, an optional `SUPABASE_JWT_SECRET` (leave empty to verify tokens against the project's JWKS), `AWS_REGION`, `S3_BUCKET` with `S3_PREFIX_DECKS` and `S3_PREFIX_RESUMES`, either `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` or an instance/task role, `REDIS_URL`, `PORT`, and `FRONTEND_ORIGIN` for CORS. `SEND_EMAIL_HOOK_SECRET` is required and the API refuses to start without it; `EMAIL_TEMPLATE_PATH` is optional and only needed if the template is mounted somewhere other than the image's copy. The Mailgun variables are optional as a group: set all three of `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` and `MAILGUN_FROM` to send real email, or none of them to log sign-in links instead. `REDIS_URL` backs three things: the queue that locks a final entry, the delivery of sign-in email, and the cached institution catalogue. The catalogue is the one that tolerates its absence — a read that cannot reach Redis falls back to the database — while the other two need it. Redis is therefore on the sign-in path — without it the API answers the Supabase hook with an unavailable error and no link is sent — and each email job is retried once before that failure is reported. Point the site at the API with `PUBLIC_PORTAL_API_URL`, including the version prefix
(`https://api.example.com/v1`): every request path the portal builds is relative to it, so a bare origin
doubles or drops the `/v1` segment.

Set both public Supabase environment variables, add the final domain to Auth's redirect allowlist, and rebuild after environment changes.

Two compose files coexist and mean different things: `compose.yaml` (from the deployment workflow) describes the frontend container, while the root `docker-compose.yml` starts Redis for local development. They are not alternatives to each other. Keep the organiser account, email provider, database, DNS, and deployment under your event organisation's control.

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
9. Rehearse the expected sign-in and upload burst, including a shared campus IP. Confirm error rates, quota usage, and email deliverability. The Mailgun plan's daily sending cap replaces Supabase's built-in sender quota, while Auth's rate limits on email requests still apply.
10. Submit a real entry through the Redis-backed queue and watch the status stream arrive in the browser while the API and Redis are running.
11. Sign in to the judging app as a judge, open a submitted project, download its deck, and save a note; then confirm a draft entry's deck is refused and a resume is refused.
12. Ask the API for a download link to a file you do not own: it must refuse. Then confirm the same object is not reachable through Supabase Storage, because those buckets no longer exist.
13. Confirm the API refuses to start when a required server-only variable (the S3 bucket, its two prefixes, `AWS_REGION`, the Supabase URL, or `SEND_EMAIL_HOOK_SECRET`) is missing, rather than failing at the first upload or the first sign-in.
14. Send a sign-in email to an address outside the team and open it in the requesting browser. A wrong `MAILGUN_API_KEY` must produce no email and the portal's send-failure message, not a false "check your inbox"; restore it and confirm the same request then works.

A maximum of 300 decks at 10 MB each is about 3 GB before replacement files or downloads. Check the selected Supabase storage, bandwidth, database, and backup quotas plus the email provider's sending cap rather than assuming a free plan covers the event. Monitor usage and leave headroom for the submission rush. Do not load-test third-party services without authority for the target project.

## Verification included in this repository

`npm run test` exercises the shared field rules, the rule-drift checks, and the cross-repository judging contract (`tests/judge-app-contract.test.ts`, which skips its comparisons unless the judging app sits beside this repository), and runs the SQL schema against a local PostgreSQL engine (PGlite), with minimal mocks for Supabase-managed Auth tables. `npm run test:api` builds the API and drives it over real HTTP with the file storage, queue and database behind injection ports, so no Redis, S3 or network is required. The SQL tests cover cross-captain isolation, organiser grants, owner immutability, final locking, server deadlines, private-file rules, and forbidden anonymous access. These tests do not replace a real Supabase Auth/Storage rehearsal; email delivery and Storage's HTTP size/MIME enforcement must still be verified in the target project.

## References

- [Supabase passwordless sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
- [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [PKCE browser requirements](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Storage access controls](https://supabase.com/docs/guides/storage/security/access-control)

## Guided portal flow

The public navigation calls the portal **Team workspace**. Participants move through Sign in, Set up team, Prepare entry, and Submitted. Project and Team views stay mounted so switching views preserves unsaved form fields and selected files. Refreshing the team still warns before discarding unsaved work.

Email sign-in has a dedicated inbox confirmation with resend cooldown and change-email recovery. Team invites remain stored through sign-in and joining requires explicit confirmation. Final submission has an in-page review and explicit confirmation before locking the entry. The receipt and roster lock update without a full reload.

Browser regression coverage lives in `tests/portal-flow.browser.mjs`. Start the Astro dev server, then run `node tests/portal-flow.browser.mjs`; it defaults to `http://127.0.0.1:4322`. Set `PORTAL_TEST_URL` for another port, `PORTAL_TEST_BROWSER` for a Playwright channel (default `chrome`), and `PLAYWRIGHT_MODULE` if Playwright is supplied outside the repository. The test reads the public Supabase URL from the local environment and intercepts every request to that origin. It sends no real email and changes no live entries. Screenshots use illustrative test accounts. Live OAuth/provider configuration and email delivery require a separate account rehearsal.
