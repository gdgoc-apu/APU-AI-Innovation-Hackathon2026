import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

export interface PortalDatabase {
  db: PGlite
  /** Runs a statement as an authenticated participant whose claims are set. */
  asUser: (id: string, anonymous?: boolean) => Promise<void>
  /** Returns the `value` column of the first row, so queries alias it `as value`. */
  scalar: (sql: string, args?: unknown[]) => Promise<string>
}

/** Applies one hand-applied file from supabase/schemas in a fresh database. */
export async function applySchema(db: PGlite, name: string) {
  await db.exec(
    await readFile(
      new URL(`../supabase/schemas/${name}`, import.meta.url),
      'utf8',
    ),
  )
}

/** Builds a database with the Supabase roles, auth and storage shims the schema expects. */
export async function createPortalDatabase(
  users: readonly string[] = [],
): Promise<PortalDatabase> {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema public, auth, storage to authenticated, anon;
    grant select, insert, update, delete on storage.objects to authenticated;
  `)
  if (users.length > 0) {
    await db.query('insert into auth.users(id) select unnest($1::uuid[])', [
      users,
    ])
  }
  return {
    db,
    async asUser(id, anonymous = false) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false),set_config('request.jwt.claims',$2,false)`,
        [id, JSON.stringify({ is_anonymous: anonymous })],
      )
      await db.exec('set role authenticated')
    },
    async scalar(sql, args = []) {
      return (await db.query<{ value: string }>(sql, args)).rows[0]!.value
    },
  }
}
