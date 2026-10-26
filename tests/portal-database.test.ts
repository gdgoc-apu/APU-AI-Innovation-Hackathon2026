import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const captainA = '11111111-1111-4111-8111-111111111111'
const captainB = '22222222-2222-4222-8222-222222222222'
const organizer = '33333333-3333-4333-8333-333333333333'
const fileA = `${captainA}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`

test('database ownership, organiser access, deadline, finalization, and storage policies', async (t) => {
  const db = new PGlite()
  try {
    // Minimal Supabase-managed structures, for local policy tests only.
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, unique(bucket_id, name));
      alter table storage.objects enable row level security;
      grant usage on schema public, auth, storage to authenticated, anon;
      grant select, insert, update, delete on storage.objects to authenticated;
      insert into auth.users values ('${captainA}'), ('${captainB}'), ('${organizer}');
    `)
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/portal.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      `insert into public.portal_organizers values ('${organizer}'); update public.portal_settings set submissions_open = true, deadline = '2099-01-01T00:00:00Z';`,
    )

    async function actAs(userId: string, anonymous = false) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
        [userId, JSON.stringify({ is_anonymous: anonymous })],
      )
      await db.exec('set role authenticated')
    }

    await t.test(
      'captain cannot create an entry owned by another user',
      async () => {
        await actAs(captainA)
        await assert.rejects(
          db.query('insert into public.submissions (owner_id) values ($1)', [
            captainB,
          ]),
        )
        await db.query(
          'insert into public.submissions (owner_id, team_name) values ($1, $2)',
          [captainA, 'Team A'],
        )
        await assert.rejects(
          db.query(
            'update public.submissions set owner_id = $1 where owner_id = $2',
            [captainB, captainA],
          ),
        )
      },
    )
    await t.test(
      'captains cannot see or update another entry or grant themselves organiser access',
      async () => {
        await actAs(captainB)
        assert.equal(
          (await db.query('select * from public.submissions')).rows.length,
          0,
        )
        assert.equal(
          (
            await db.query(
              'update public.submissions set team_name = $1 returning id',
              ['Hijacked'],
            )
          ).rows.length,
          0,
        )
        await assert.rejects(
          db.query('insert into public.portal_organizers values ($1)', [
            captainB,
          ]),
        )
        assert.equal(
          (
            await db.query(
              'update public.portal_settings set submissions_open = false returning id',
            )
          ).rows.length,
          0,
        )
        await db.query(
          'insert into public.submissions (owner_id) values ($1)',
          [captainB],
        )
      },
    )
    await t.test(
      'organisers can review entries but cannot edit another captain’s work',
      async () => {
        await actAs(organizer)
        assert.equal(
          (await db.query('select id from public.submissions')).rows.length,
          2,
        )
        assert.equal(
          (
            await db.query(
              'update public.submissions set team_name = $1 returning id',
              ['Edited by organiser'],
            )
          ).rows.length,
          0,
        )
      },
    )
    await t.test(
      'storage is private, owner-scoped, and does not allow overwriting files',
      async () => {
        await actAs(captainA)
        await db.query(
          'insert into storage.objects (bucket_id, name) values ($1, $2)',
          ['pitch-decks', fileA],
        )
        await assert.rejects(
          db.query(
            'insert into storage.objects (bucket_id, name) values ($1, $2)',
            [
              'pitch-decks',
              `${captainB}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.pdf`,
            ],
          ),
        )
        assert.equal(
          (
            await db.query(
              'update storage.objects set name = name returning id',
            )
          ).rows.length,
          0,
        )
        await actAs(captainB)
        assert.equal(
          (await db.query('select * from storage.objects')).rows.length,
          0,
        )
        await actAs(organizer)
        assert.equal(
          (await db.query('select * from storage.objects')).rows.length,
          1,
        )
      },
    )
    await t.test(
      'finalization requires complete fields and locks both the entry and deck',
      async () => {
        await actAs(captainA)
        await assert.rejects(
          db.query(
            "update public.submissions set status = 'submitted' where owner_id = $1",
            [captainA],
          ),
        )
        await db.query(
          `update public.submissions set project_title = 'Campus AI', track_id = 'human', summary = $1, repository_url = 'https://github.com/team/project', deck_path = $2 where owner_id = $3`,
          [
            'A working prototype that helps students navigate their campus more easily.',
            fileA,
            captainA,
          ],
        )
        const version = await db.query<{ version: number }>(
          'select version from public.submissions where owner_id = $1',
          [captainA],
        )
        assert.equal(
          (
            await db.query(
              'update public.submissions set team_name = $1 where owner_id = $2 and version = $3 returning id',
              ['Stale edit', captainA, version.rows[0]!.version - 1],
            )
          ).rows.length,
          0,
        )
        const result = await db.query<{ submitted_at: string }>(
          "update public.submissions set status = 'submitted' where owner_id = $1 returning submitted_at",
          [captainA],
        )
        assert.ok(result.rows[0]?.submitted_at)
        assert.equal(
          (
            await db.query(
              'update public.submissions set summary = $1 where owner_id = $2 returning id',
              ['Tampered', captainA],
            )
          ).rows.length,
          0,
        )
        assert.equal(
          (
            await db.query(
              'delete from storage.objects where name = $1 returning id',
              [fileA],
            )
          ).rows.length,
          0,
        )
        await assert.rejects(
          db.query(
            'insert into storage.objects (bucket_id, name) values ($1, $2)',
            [
              'pitch-decks',
              `${captainA}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.pdf`,
            ],
          ),
        )
      },
    )
    await t.test(
      'deadline is enforced even when a caller bypasses the interface',
      async () => {
        await actAs(organizer)
        await db.exec(
          "update public.portal_settings set deadline = '2000-01-01T00:00:00Z'",
        )
        await actAs(captainB)
        assert.equal(
          (
            await db.query(
              'update public.submissions set team_name = $1 returning id',
              ['Late edit'],
            )
          ).rows.length,
          0,
        )
        await assert.rejects(
          db.query(
            'insert into storage.objects (bucket_id, name) values ($1, $2)',
            [
              'pitch-decks',
              `${captainB}/dddddddd-dddd-4ddd-8ddd-dddddddddddd.pdf`,
            ],
          ),
        )
      },
    )
    await t.test(
      'anonymous identities and unauthenticated API roles cannot create submissions',
      async () => {
        await actAs(organizer)
        await db.exec(
          "update public.portal_settings set deadline = '2099-01-01T00:00:00Z'",
        )
        await actAs(organizer, true)
        await assert.rejects(
          db.query('insert into public.submissions (owner_id) values ($1)', [
            organizer,
          ]),
        )
        await db.exec('reset role; set role anon')
        await assert.rejects(db.exec('select * from public.submissions'))
      },
    )
    await db.exec('reset role')
    const bucket = await db.query<{
      public: boolean
      file_size_limit: number
      allowed_mime_types: string[]
    }>(
      'select public, file_size_limit, allowed_mime_types from storage.buckets',
    )
    assert.equal(bucket.rows[0]?.public, false)
    assert.equal(Number(bucket.rows[0]?.file_size_limit), 10485760)
    assert.deepEqual(bucket.rows[0]?.allowed_mime_types, ['application/pdf'])
  } finally {
    await db.close()
  }
})
