# Branded authentication email

`sign-in.html` is the body of every sign-in email, for both **Magic Link** and **Confirm signup**. It works for an existing participant or someone creating their first account, without duplicating the template. HTML tables and inline styles are intentional: email clients do not run React, Astro, or Tailwind.

The API renders this template — it is not pasted into the Supabase dashboard. The file ships inside the API image and is read once at boot, so an edit takes a redeploy and a restart, not a dashboard save. Three placeholders are substituted: `{{ .ConfirmationURL }}`, `{{ .Email }}`, and `{{ .SiteURL }}`.

## Preview the design

Run `npm run email:preview`, then open `http://127.0.0.1:4324/`. The server reads the source template on each request, so refresh after editing it. `http://127.0.0.1:4324/?long=1` checks a long recipient address. The button and backup link lead to a local explanation, not an authentication endpoint. No email is sent, no credentials are needed, and all recipient/token values are illustrative. Stop the server with Ctrl+C.

The preview and the API render through the same function, so what you see locally is the body the hook sends. The preview is a local developer tool, not a public website route: it binds only to loopback and does not ship in the Astro website. Check desktop and phone widths, keyboard access, and images-disabled rendering here; final Gmail/Outlook and dark-mode checks must use real inboxes.

## Enable the Send Email Hook

Supabase's built-in email sender only delivers to project-team addresses and has a small hourly allowance, so the project hands authentication email to the API instead. The API is a normal HTTP route: `POST /v1/hooks/send-email`.

1. Deploy the API and confirm it starts. It refuses to boot without a usable `SEND_EMAIL_HOOK_SECRET`, so a broken secret is a deploy failure rather than a silent sign-in outage.
2. In the dashboard, open **Authentication → Hooks → Send Email Hook**, enable it, and set the URL to `https://YOUR-API-HOST/v1/hooks/send-email`. The route is public by design: Supabase calls it server-to-server with no participant session, so it cannot be behind the portal's session guard.
3. Copy the generated secret — it starts with `v1,whsec_` — into the API's environment as `SEND_EMAIL_HOOK_SECRET`, then restart the API. The API verifies every hook request's signature with it and answers `401` to anything it cannot verify.
4. Configure delivery. With Mailgun credentials present the API hands the rendered message to Mailgun through its official client, on the API's queue worker; without them it writes the message and its link to the API log instead, which is what makes a laptop work with no provider account. Either way the queue needs `REDIS_URL` reachable, because the hook waits for the job's result: one retry, then a real failure answer rather than a silent success.
   - `MAILGUN_API_KEY` — the account's private API key.
   - `MAILGUN_DOMAIN` — a sending domain verified in Mailgun, including SPF/DKIM and a DMARC policy.
   - `MAILGUN_FROM` — the sender identity, for example `GDG on Campus APU <signin@mg.your-domain.example>`.
   - `MAILGUN_API_BASE` — optional; set `https://api.eu.mailgun.net` for an EU-region account.
5. Leave Auth's **Site URL** and redirect allowlist as they are. The hook builds the link against the project's own `/auth/v1/verify` endpoint with the payload's redirect target, so the portal's existing PKCE handoff still completes the session. A redirect target on another origin is replaced with the portal home instead of being emailed.
6. Set Auth's Site URL to the deployed website's HTTPS **origin without a trailing slash**, for example `https://your-event-domain.example`. The logo uses `{{ .SiteURL }}/apple-touch-icon.png`, the existing chapter symbol from the website. If images are blocked, the text wordmark still identifies the sender. Localhost images cannot load for other recipients; use the deployed website when testing delivery.

Installing the hook through the dashboard needs project-owner rights. The publishable key cannot enable a hook or set a sender identity.

## What the hook replaces, and what it does not

- Enabling the hook replaces Supabase's built-in sender completely; the custom SMTP settings in the dashboard are no longer used for these emails and do not need to be configured.
- Disabling the Email provider disables email sign-in entirely, hook or no hook. Turning the provider off to "stop the default emails" also stops participants from signing in.
- Google sign-in is untouched: it is OAuth, not email.
- If the hook is enabled but the API is unreachable, no email is produced and Supabase reports the failure. A participant sees the portal's "we couldn't send your link" message rather than a false "check your inbox".
- A provider rejection or timeout is answered as an error, never as success, so that message stays honest. The API does not retry on the participant's behalf; the portal's resend control is the retry.

## Rotate the secret

Rotate in one window: update the secret in the Supabase hook settings and in the API's environment, then restart the API. The old value stops working the moment Supabase generates a new one. While the two sides disagree, every sign-in email is refused (`401` in the API log) and participants see the portal's send-failure message; nothing is half-delivered. Local development uses its own secret in the gitignored `.env`, so rotating production never affects a laptop.

## Delivery rehearsal

- Request a link for a non-team address on the deployed project. The message must arrive from the configured sender identity, not from a Supabase address.
- Check the subject, From name/address, logo, visible backup link, and phone layout in real Gmail and Outlook inboxes, including with remote images disabled.
- Open the link in the requesting browser and verify the portal finishes sign-in, landing on the path that was requested. Open a fresh link on a phone. Reusing an already-used link must fail safely.
- Break a provider credential on purpose (for example a wrong `MAILGUN_API_KEY`), request a link, and confirm no email arrives and the portal shows its send-failure message; then restore it. That is the only way to know the failure path is honest before participants find it.
- Send one real email to an address outside the team, on camera, as part of the demo runbook: everything else can be green while the hosted project still cannot reach a stranger's inbox.
- Ensure the provider does not rewrite or track authentication links. Security software can consume single-use links while scanning; investigate real delivery failures with the provider before changing the authentication flow.
- No fixed expiry duration is printed: the email should stay accurate when the configured Auth expiry changes. No OTP is shown because the current portal does not offer code entry.

The provider plan's daily sending cap, not Supabase's built-in sender quota, is the ceiling on delivered sign-in email for the event. Supabase's Auth rate limits on email requests still apply on top of it. Check the cap before the submission rush and leave headroom.

References: [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [Mailgun sending](https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/).
