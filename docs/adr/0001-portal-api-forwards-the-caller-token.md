# 1. The portal API forwards the caller's token and holds no service-role key

Date: 2026-10-27

## Status

Accepted. Open to being overruled by the event organisers.

## Context

The portal moved from a browser-only application (Supabase JS straight from the page) to a site plus a
NestJS API. The API had to read and write the same tables the browser used to touch.

Three shapes were available:

1. **Forward the caller's token.** The API passes the incoming `Authorization: Bearer …` to Supabase on
   every call, so row-level security decides what the call may do.
2. **A privileged API client** using the `service_role` key (or direct Postgres with hand-set role and
   claims). The API becomes the authority and RLS is bypassed.
3. **A service identity** for the worker that processes finalisation jobs, on the same basis as (2).

The architecture diagram drawn before implementation assumed shape 2.

## Decision

The API uses shape 1 and shape 3 is rejected with it. It holds no `service_role` key, no database
password, and no elevated credential of any kind. Every table read and write carries the caller's own
token; the only secrets the API keeps are its S3 credentials and Redis URL.

## Consequences

**What this buys.** The PGlite policy suite proves rules that actually run in production. Under shape 2,
most of those policies would be inert — the tests would pass while enforcing nothing — and the portal's
security story would rest on API code correctness rather than on the database. Authorisation also stays
in one place instead of being duplicated per endpoint.

**What it costs.**

- The browser's token still works against PostgREST directly. The API is the only path the product uses,
  not the only path that exists. Documentation says exactly that rather than claiming the path is closed.
- A submitted job carries the caller's token (`FinaliseJob.accessToken`) so the worker, too, acts as the
  caller. Tokens therefore live briefly inside Redis job data. Mitigations: `removeOnComplete` and
  `removeOnFail` age out jobs, jobs older than the token's expiry are refused, and tokens are never logged.
- The API can only do what RLS lets the caller do, so genuinely cross-user operations (an organiser
  listing registrations) are expressed as policies, not as privileged queries.
- Object bytes are the one deliberate exception: S3 trusts a presigned URL, so the API authorises the
  signing rather than each byte.

## Alternatives rejected

- **Direct Postgres with per-request `set local role`/claims.** Closes the direct path, but rewrites every
  query as hand-written SQL and needs an upload proxy, for a benefit the policy suite does not otherwise
  provide.
- **`service_role` with RPC-only access.** Closes the direct path but bypasses RLS, making the existing
  policy suite prove rules that nothing enforces.
