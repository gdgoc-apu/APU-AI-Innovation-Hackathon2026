# Ops runbook

Two procedures: **A. roll the app back to an earlier build**, and **B. move the database to a different Supabase project** when the current one is unusable.

Fill in the values below once. Every command block starts with an `export` block that uses them, so it can be pasted as-is.

| Placeholder                 | Value | Where to find it                                     |
| --------------------------- | ----- | ---------------------------------------------------- |
| `<VPS_USER>`                |       | GitHub repo → Settings → Variables → `VPS_USER`      |
| `<VPS_HOST>`                |       | GitHub repo → Settings → Variables → `VPS_HOST`      |
| `<DOMAIN>`                  |    https://apu-cloud-innovation-hackathon.gdgocapu.com/   | The public site domain, e.g. `hackathon.example.com` |
| `<GITHUB_REPO>`             |       | `owner/repo`, for the `gh` CLI                       |
| `<S3_BUCKET>`               |    apu-cloud-innovation-hackathon-bucket   | GitHub repo → Settings → Variables → `S3_BUCKET`     |
| `<AWS_REGION>`              |    ap-southeast-1   | GitHub repo → Settings → Variables → `AWS_REGION`    |
| `<CURRENT_SUPABASE_REF>`    |       | Current project URL: `https://<ref>.supabase.co`     |
| `<BACKUP_SUPABASE_ACCOUNT>` |       | Account/org that will host the replacement project   |
| `<GOOGLE_CLOUD_PROJECT>`    |       | Google Cloud project holding the OAuth client        |

---

## A. Application rollback

Use when a deploy broke the site or the API. **This does not undo database changes**: if the bad release ran a migration, fix the schema separately.

### 1. Find the build to go back to

Every deployed image stays on the VPS, tagged with its commit SHA.

```bash
export VPS_USER='<VPS_USER>'
export VPS_HOST='<VPS_HOST>'

ssh "$VPS_USER@$VPS_HOST" \
  "docker images apu-hackathon-api --format '{{.Tag}}  {{.CreatedSince}}'; grep ^TAG= ~/apu-hackathon/.env"
```

The `TAG=` line is what is running now. Pick the SHA just before it (cross-check with `git log --oneline` on `main`).

### 2. Redeploy that build

**Option 1 (preferred): GitHub Actions.** Actions → **CD** → Run workflow → `tag` = the SHA from step 1. Or:

```bash
export GITHUB_REPO='<GITHUB_REPO>'
export TAG='<SHA_TO_ROLL_BACK_TO>'

gh workflow run CD --repo "$GITHUB_REPO" -f tag="$TAG"
gh run watch --repo "$GITHUB_REPO"
```

**Option 2: directly on the VPS** (if GitHub Actions is down).

```bash
export VPS_USER='<VPS_USER>'
export VPS_HOST='<VPS_HOST>'
export TAG='<SHA_TO_ROLL_BACK_TO>'

ssh "$VPS_USER@$VPS_HOST" \
  "cd ~/apu-hackathon && sed -i 's/^TAG=.*/TAG=$TAG/' .env && docker compose up -d"
```

Both options use the compose files currently on `main`/the VPS, not the old commit's. That only matters if `docker-compose*.yml` changed between the two builds.

### 3. Verify

```bash
export DOMAIN='<DOMAIN>'

curl -fsS "https://$DOMAIN/health" && echo
ssh "$VPS_USER@$VPS_HOST" "cd ~/apu-hackathon && docker compose ps"
```

Then load the site and sign in once.

### 4. Stop it redeploying

The next push to `main` deploys again. `git revert` the bad commit and push that, so `main` matches what is running.

---

## B. Database failover to a different Supabase project

Use when the current project is gone or unusable (plan limits, paused, account problem). Data comes from the newest snapshot in S3 (taken every 12 hours by the **DB snapshot** workflow), so **writes since that snapshot are lost**. If the old project is still readable, run **DB snapshot** by hand first to get a fresh one.

What carries over: all `public` and `portal_private` tables, functions, policies and grants, plus every user account. What does not: auth settings (dashboard config), and live sessions, so **everyone signs in again**.

Run the steps below from any machine with Docker. Use `postgres:18-alpine` so `pg_restore` is at least the server's version.

### 1. Create the new project

In `<BACKUP_SUPABASE_ACCOUNT>`: new project, same region as before. Then record:

| Placeholder             | Value | Where to find it                                                   |
| ----------------------- | ----- | ------------------------------------------------------------------ |
| `<NEW_SUPABASE_REF>`    |   https://nzcynjnbnxbtxodgnenb.supabase.co / nzcynjnbnxbtxodgnenb   | Project URL `https://<ref>.supabase.co`                            |
| `<NEW_DB_URL>`          |   postgresql://postgres.nzcynjnbnxbtxodgnenb:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres    | Connect → **Session pooler** URI (port 5432), with the DB password |
| `<NEW_PUBLISHABLE_KEY>` |   sb_publishable_NSdCk5j3n949E1S7yH82jQ_eE51OXbQ    | Project Settings → API Keys → publishable key                      |

Database → Extensions: enable any extension the old project had enabled beyond the defaults.

### 2. Download the newest snapshot

```bash
export S3_BUCKET='<S3_BUCKET>'
export AWS_REGION='<AWS_REGION>'

aws s3 ls "s3://$S3_BUCKET/snapshots/"
aws s3 cp "s3://$S3_BUCKET/snapshots/<NEWEST_FILE>.dump" snapshot.dump
```

(Or download it from the S3 console into the current folder as `snapshot.dump`.)

### 3. Restore

Run this on the VPS (Linux, Docker already installed), in the folder that holds `snapshot.dump`. `$PWD` is the shell's built-in "current folder" and is mounted into the container as `/work`, which is how the container sees `snapshot.dump` and writes `toc.txt` back next to it. On Windows Git Bash this path conversion breaks; use the VPS or WSL.

Order matters: your tables reference `auth.users`, so users go in first.

```bash
export NEW_DB_URL='<NEW_DB_URL>'
PG="docker run --rm -i -v $PWD:/work -w /work -e NEW_DB_URL postgres:18-alpine"

# 3-pre. The target must be empty. Both numbers must be 0; if not, see "Target is not empty" below.
$PG psql "$NEW_DB_URL" -tA -c "
  select (select count(*) from auth.users) as users,
         (select count(*) from pg_tables where schemaname in ('public', 'portal_private')) as tables;"

# 3a. Split the snapshot's contents: auth rows (minus the auth service's own migration history)
#     and any triggers on auth tables. The new project already has its own auth tables.
$PG pg_restore -l snapshot.dump > toc.txt
grep -E ' (TABLE DATA|SEQUENCE SET) auth ' toc.txt | grep -v ' schema_migrations ' > auth-data.list
grep -E ' TRIGGER auth ' toc.txt > auth-triggers.list || true

# 3b. User accounts. Replica mode skips triggers and foreign-key checks while loading,
#     so table order does not matter. All-or-nothing: any error rolls it back.
$PG sh -c '{ echo "SET session_replication_role = replica;"; \
  pg_restore --data-only -L auth-data.list -f - snapshot.dump; } \
  | psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 --single-transaction'

# 3c. Your schemas: structure, data, policies, grants.
$PG psql "$NEW_DB_URL" -c 'create schema if not exists portal_private;'
$PG pg_restore --no-owner -n public -n portal_private -d "$NEW_DB_URL" snapshot.dump

# 3d. Triggers on auth tables (only if the snapshot had any).
[ -s auth-triggers.list ] && $PG pg_restore --no-owner -L auth-triggers.list -d "$NEW_DB_URL" snapshot.dump
```

3c keeps going past errors and prints them at the end. **Expected:** `schema "public" already exists` / `schema "portal_private" already exists`. **Anything else, stop and read it.**

#### Target is not empty

The restore assumes a blank project. Into one that already has data it fails partway: 3b rolls back on the first duplicate user, and 3c errors on every existing table and leaves a mix of old and restored rows.

If the target has data (for example from a practice run), **delete and recreate the project** (Project Settings → General → Delete project), then start again from step 1. Hand-wiping a Supabase project is easy to get subtly wrong (lost default grants for `anon`/`authenticated`), so a fresh project is the safe path. If the target holds anything you need, do not use it as the failover target.

### 4. Check the data

```bash
$PG psql "$NEW_DB_URL" -c 'analyze;' -c "
  select schemaname, relname, n_live_tup as rows
  from pg_stat_user_tables
  where schemaname in ('public', 'portal_private', 'auth')
  order by 1, 2;"
```

Spot-check `auth.users`, `portal_teams` and `portal_team_members` against what you expect (registration count, team count).

### 5. Auth settings in the new project's dashboard

These live in Supabase's config, not the database.

- **Authentication → URL Configuration:** Site URL `https://<DOMAIN>`, plus the same redirect URLs as the old project.
- **Authentication → Providers → Google:** same client ID and secret as the old project.
- **Google Cloud (`<GOOGLE_CLOUD_PROJECT>`) → Credentials → the OAuth client:** add `https://<NEW_SUPABASE_REF>.supabase.co/auth/v1/callback` to Authorized redirect URIs.
- **Authentication → Hooks → Send Email:** HTTPS, URL `https://<DOMAIN>/v1/hooks/send-email`. Generate a secret and keep it as `<NEW_HOOK_SECRET>` for step 6.
- Copy any other auth settings that differ from defaults (email OTP expiry, rate limits).

| Placeholder         | Value |
| ------------------- | ----- |
| `<NEW_HOOK_SECRET>` |       |

### 6. Point the app at the new project

**GitHub repo → Settings → Secrets and variables → Actions:**

| Kind     | Name                              | New value                                                |
| -------- | --------------------------------- | -------------------------------------------------------- |
| Variable | `PUBLIC_SUPABASE_URL`             | `https://<NEW_SUPABASE_REF>.supabase.co`                 |
| Variable | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `<NEW_PUBLISHABLE_KEY>`                                  |
| Secret   | `SUPABASE_DB_URL`                 | `<NEW_DB_URL>` (snapshots now come from the new project) |

**VPS `.env`** (`~/apu-hackathon/.env`), then restart the API:

```bash
export VPS_USER='<VPS_USER>'
export VPS_HOST='<VPS_HOST>'

ssh "$VPS_USER@$VPS_HOST"
cd ~/apu-hackathon && cp .env .env.before-failover && nano .env
```

| Key                               | New value                                                              |
| --------------------------------- | ---------------------------------------------------------------------- |
| `PUBLIC_SUPABASE_URL`             | `https://<NEW_SUPABASE_REF>.supabase.co`                               |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `<NEW_PUBLISHABLE_KEY>`                                                |
| `SUPABASE_JWKS_URL`               | `https://<NEW_SUPABASE_REF>.supabase.co/auth/v1/.well-known/jwks.json` |
| `SUPABASE_JWT_SECRET`             | Remove, or set to the new project's JWT secret if it was set before    |
| `SEND_EMAIL_HOOK_SECRET`          | `<NEW_HOOK_SECRET>`                                                    |

```bash
docker compose up -d api
```

**Rebuild the frontend** (the Supabase URL is baked in at build time): Actions → **CI** → Run workflow on `main`. CD deploys it when CI finishes.

```bash
export GITHUB_REPO='<GITHUB_REPO>'
gh workflow run CI --repo "$GITHUB_REPO" --ref main
```

Queued email and submission jobs wait in Redis on the VPS and are processed once the API is back.

### 7. Verify

- `curl -fsS https://<DOMAIN>/health`
- In a private window: sign in with Google, and with an email link. An existing participant should see their team and saved project.
- An organiser account can open organiser review.
- Next day: the **DB snapshot** workflow ran green against the new project.

### 8. Tell participants

Post in Discord: the portal moved, everyone needs to sign in again, and work saved after `<SNAPSHOT_TIME>` may need re-entering.
