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
      create function storage.protect_delete() returns trigger language plpgsql as $$
        begin
          raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.'
            using errcode = '42501';
        end;
      $$;
      create trigger protect_delete before delete on storage.buckets
        for each row execute function storage.protect_delete();
      create trigger protect_delete before delete on storage.objects
        for each row execute function storage.protect_delete();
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
      await readFile(
        new URL('../supabase/schemas/profiles.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/s3-files.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/website-url.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/demo-url-required.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.query('insert into public.portal_organizers values ($1)', [
      organizer,
    ])
    await db.query(
      `update public.portal_settings set submissions_open = true, deadline = $1`,
      ['2099-01-01T00:00:00Z'],
    )

    async function actAs(userId: string, anonymous = false) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
        [userId, JSON.stringify({ is_anonymous: anonymous })],
      )
      await db.exec('set role authenticated')
    }

    async function insertProfile(
      userId: string,
      overrides: Partial<{
        ic_name: string
        university: string
        course: string
        study_year: number
        whatsapp: string
      }> = {},
    ) {
      const row = {
        ic_name: 'Nur Aisyah Rahman',
        university: 'Asia Pacific University',
        course: 'Computer Science',
        study_year: 2,
        whatsapp: '+60123456789',
        ...overrides,
      }
      return db.query(
        `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          userId,
          row.ic_name,
          row.university,
          row.course,
          row.study_year,
          row.whatsapp,
        ],
      )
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
      'file access is no longer described by the database',
      async () => {
        await db.exec('reset role')
        const policies = await db.query<{ count: string }>(
          "select count(*)::text as count from pg_policies where schemaname = 'storage' and tablename = 'objects'",
        )
        assert.equal(policies.rows[0]?.count, '0')
        // The empty buckets outlive the file: Supabase blocks deleting them in SQL, so
        // removing them is a deployment step through the Storage API.
        await assert.rejects(
          db.query("delete from storage.buckets where id = 'pitch-decks'"),
          /Direct deletion from storage tables is not allowed/,
        )
      },
    )
    await t.test(
      'a deck key must sit under the owner and end in .pdf',
      async () => {
        await actAs(captainA)
        await assert.rejects(
          db.query(
            'update public.submissions set deck_path = $1 where owner_id = $2',
            [`${captainB}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.pdf`, captainA],
          ),
        )
        await assert.rejects(
          db.query(
            'update public.submissions set deck_path = $1 where owner_id = $2',
            [`${captainA}/not-a-deck.txt`, captainA],
          ),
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
        // The deployed website is optional in a draft but required to submit.
        await assert.rejects(
          db.query(
            "update public.submissions set status = 'submitted' where owner_id = $1",
            [captainA],
          ),
          /website/,
        )
        await assert.rejects(
          db.query(
            'update public.submissions set website_url = $1 where owner_id = $2',
            ['http://campus-ai.example.com', captainA],
          ),
        )
        await db.query(
          'update public.submissions set website_url = $1 where owner_id = $2',
          ['https://campus-ai.example.com', captainA],
        )
        // The demo video link is likewise required to submit.
        await assert.rejects(
          db.query(
            "update public.submissions set status = 'submitted' where owner_id = $1",
            [captainA],
          ),
          /demo video/,
        )
        await db.query(
          'update public.submissions set demo_url = $1 where owner_id = $2',
          ['https://youtu.be/dQw4w9WgXcQ', captainA],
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
    await t.test(
      'participants capture their own profile and consent is timestamped once',
      async () => {
        await actAs(captainA)
        const first = await db.query<{ consented_at: string }>(
          `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
           values ($1, 'Nur Aisyah Rahman', 'Asia Pacific University', 'Computer Science', 2, '+60123456789')
           returning consented_at`,
          [captainA],
        )
        assert.ok(first.rows[0]?.consented_at)
        await assert.rejects(insertProfile(captainB))
        const updated = await db.query<{
          consented_at: string
          course: string
        }>(
          `update public.portal_profiles set course = 'Data Science', consented_at = '2000-01-01T00:00:00Z'
           where user_id = $1 returning consented_at, course`,
          [captainA],
        )
        assert.equal(updated.rows[0]?.course, 'Data Science')
        assert.equal(
          new Date(updated.rows[0]!.consented_at).getTime(),
          new Date(first.rows[0]!.consented_at).getTime(),
        )
      },
    )
    await t.test('the database refuses invalid profile values', async () => {
      await actAs(captainB)
      const invalid = [
        { ic_name: 'A' },
        { ic_name: 'x'.repeat(81) },
        { university: 'A' },
        { course: 'A' },
        { study_year: 0 },
        { study_year: 9 },
        { whatsapp: '0123456789' },
        { whatsapp: '+60' },
      ]
      for (const overrides of invalid)
        await assert.rejects(
          insertProfile(captainB, overrides),
          `expected the database to refuse ${JSON.stringify(overrides)}`,
        )
      await insertProfile(captainB)
    })
    await t.test(
      'only the owner and an organiser can read a profile',
      async () => {
        await actAs(captainA)
        assert.equal(
          (await db.query('select user_id from public.portal_profiles')).rows
            .length,
          1,
        )
        await actAs(captainB)
        assert.equal(
          (await db.query('select user_id from public.portal_profiles')).rows
            .length,
          1,
        )
        assert.equal(
          (
            await db.query(
              `update public.portal_profiles set course = 'Hijacked' where user_id = $1 returning user_id`,
              [captainA],
            )
          ).rows.length,
          0,
        )
        await actAs(organizer)
        assert.equal(
          (await db.query('select user_id from public.portal_profiles')).rows
            .length,
          2,
        )
        await db.exec('reset role; set role anon')
        await assert.rejects(db.exec('select * from public.portal_profiles'))
      },
    )
    const resumeA = `${captainA}/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf`
    const resumeB = `${captainB}/ffffffff-ffff-4fff-8fff-ffffffffffff.pdf`
    const namedResume = `${captainB}/ffffffff-ffff-4fff-8fff-ffffffffffff-my-resume.pdf`

    await t.test(
      'a resume key is recorded and must belong to the uploader',
      async () => {
        await actAs(captainA)
        const updated = await db.query<{ resume_path: string }>(
          'update public.portal_profiles set resume_path = $1 where user_id = $2 returning resume_path',
          [resumeA, captainA],
        )
        assert.equal(updated.rows[0]?.resume_path, resumeA)
        await actAs(captainB)
        await assert.rejects(
          db.query(
            'update public.portal_profiles set resume_path = $1 where user_id = $2',
            [resumeA, captainB],
          ),
        )
        await assert.rejects(
          db.query(
            'update public.portal_profiles set resume_path = $1 where user_id = $2',
            ['not-a-pdf.txt', captainB],
          ),
        )
        const own = await db.query<{ resume_path: string }>(
          'update public.portal_profiles set resume_path = $1 where user_id = $2 returning resume_path',
          [resumeB, captainB],
        )
        assert.equal(own.rows[0]?.resume_path, resumeB)
      },
    )

    await t.test(
      'a resume key may carry the file name but nothing else',
      async () => {
        await actAs(captainB)
        const named = await db.query<{ resume_path: string }>(
          'update public.portal_profiles set resume_path = $1 where user_id = $2 returning resume_path',
          [namedResume, captainB],
        )
        assert.equal(named.rows[0]?.resume_path, namedResume)
        for (const refused of [
          `${captainB}/my-resume.pdf`,
          `${captainB}/ffffffff-ffff-4fff-8fff-ffffffffffff/../escape.pdf`,
          `${captainA}/ffffffff-ffff-4fff-8fff-ffffffffffff-my-resume.pdf`,
        ])
          await assert.rejects(
            db.query(
              'update public.portal_profiles set resume_path = $1 where user_id = $2',
              [refused, captainB],
            ),
            refused,
          )
      },
    )
  } finally {
    await db.close()
  }
})
