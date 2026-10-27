# Branded authentication email

Use `sign-in.html` for both **Magic Link** and **Confirm signup**. The email works for an existing participant or someone creating their first account, without duplicating the template. HTML tables and inline styles are intentional: email clients do not run React, Astro, or Tailwind.

## Preview the design

Run `npm run email:preview`, then open `http://127.0.0.1:4324/`. The server reads the source template on each request, so refresh after editing it. `http://127.0.0.1:4324/?long=1` checks a long recipient address. The button and backup link lead to a local explanation, not an authentication endpoint. No email is sent, no credentials are needed, and all recipient/token values are illustrative. Stop the server with Ctrl+C.

The preview is a local developer tool, not a public website route. It binds only to loopback and does not ship in the Astro website. Check desktop and phone widths, keyboard access, and images-disabled rendering here; final Gmail/Outlook and dark-mode checks must use real inboxes.

## Install on the hosted project

1. Open Supabase → Authentication → Email → Templates (or Email Templates in your dashboard version).
2. Open **Magic Link**, set the subject to **Sign in to APU Cloud Innovation Hackathon 2026**, paste the complete contents of `sign-in.html` into the body editor, and save.
3. Repeat for **Confirm signup**, with subject **Welcome to APU Cloud Innovation Hackathon 2026 · Confirm your account**. Keep the same body.
4. Keep `{{ .ConfirmationURL }}` exactly as written. Supabase generates a secure URL appropriate to the email type. Do not substitute `SiteURL` for the button URL, insert a fixed token, or add email click tracking. The portal uses PKCE: request and open the link in the same browser/device.
5. Set Auth's Site URL to the deployed website's HTTPS **origin without a trailing slash**, for example `https://your-event-domain.example`. The logo uses `{{ .SiteURL }}/apple-touch-icon.png`, the existing chapter symbol from the website. If images are blocked, the text wordmark still identifies the sender. Localhost images cannot load for other recipients; use the deployed website when testing delivery. No authentication token appears in the image URL.
6. In custom SMTP settings, use sender name **GDG on Campus APU** and an address on a domain you control and have verified with the email provider. Configure SPF/DKIM and the appropriate DMARC policy with that provider. Set a monitored reply-to address if your provider supports it. Never invent a sender address or put SMTP secrets in frontend environment variables.

The public Supabase publishable key cannot update email templates or sender configuration. Install these through the dashboard as a project owner. An HTML preview does not mean the hosted email has changed.

## Delivery rehearsal

- Request a link for a new account and for an existing account. Verify the relevant confirmation and magic-link templates are both branded.
- Check the subject, From name/address, logo, visible backup link, and phone layout in real Gmail and Outlook inboxes, including with remote images disabled.
- Open the link in the requesting browser and verify the portal finishes sign-in. Reusing an already-used link should fail safely. Check the portal's return URL allowlist if it returns to the wrong page.
- Ensure your SMTP provider does not rewrite/track authentication links. Security software can consume single-use links while scanning; investigate real delivery failures with your provider before changing the authentication flow.
- No fixed expiry duration is printed: the email should stay accurate when the configured Auth expiry changes. No OTP is shown because the current portal does not offer code entry.

References: [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [SMTP configuration](https://supabase.com/docs/guides/auth/auth-smtp).
