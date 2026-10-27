import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const leader = '11111111-1111-4111-8111-111111111111'
const judge = '55555555-5555-4555-8555-555555555555'
const outsider = '66666666-6666-4666-8666-666666666666'
const deck = `${leader}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`

test('judges can read submitted entries and leave private comments', async (t) => {
  const db = new PGlite()
  try {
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
      insert into auth.users values('${leader}'),('${judge}'),('${outsider}');
    `)
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/portal.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      `update public.portal_settings set submissions_open = true, deadline = '2099-01-01T00:00:00Z';`,
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/profiles.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.query(
      `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
       values ($1, 'Judge Demo Leader', 'Asia Pacific University', 'Computer Science', 2, '+60123456789')`,
      [leader],
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/teams.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/judges.sql', import.meta.url),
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
        new URL('../supabase/schemas/score-precision.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(`insert into public.portal_judges values ('${judge}');`)

    async function asUser(id: string) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
        [id, JSON.stringify({ is_anonymous: false })],
      )
      await db.exec('set role authenticated')
    }

    let submissionId = ''
    await t.test('leader can submit an entry', async () => {
      await asUser(leader)
      await db.query(`select public.portal_create_team($1, $2)`, [
        'Judge Demo',
        'campus',
      ])
      await db.query(
        `insert into public.submissions(owner_id, project_title, track_id, summary, repository_url)
         values ($1, 'Demo project', 'campus', $2, 'https://github.com/example/demo')`,
        [leader, 'A'.repeat(60)],
      )
      const submitted = await db.query<{ id: string }>(
        `update public.submissions set deck_path = $1, status = 'submitted' where owner_id = $2 returning id`,
        [deck, leader],
      )
      submissionId = submitted.rows[0]!.id
      assert.ok(submissionId)
    })

    await t.test('judges can see submitted entries', async () => {
      await asUser(judge)
      const rows = await db.query<{ status: string }>(
        'select status from public.submissions',
      )
      assert.equal(rows.rows.length, 1)
      assert.equal(rows.rows[0]?.status, 'submitted')
    })

    await t.test('outsiders cannot read submissions or comments', async () => {
      await asUser(outsider)
      assert.equal(
        (await db.query('select * from public.submissions')).rows.length,
        0,
      )
      assert.equal(
        (await db.query('select * from public.submission_comments')).rows
          .length,
        0,
      )
    })

    await t.test('judges can upsert and delete their own comment', async () => {
      await asUser(judge)
      const created = await db.query<{ id: string }>(
        `insert into public.submission_comments(submission_id, author_id, body, score)
         values ($1, $2, 'Strong campus fit.', 8) returning id`,
        [submissionId, judge],
      )
      const commentId = created.rows[0]!.id
      assert.ok(commentId)
      await db.query(
        `update public.submission_comments set body = $1, score = 9 where id = $2`,
        ['Updated note.', commentId],
      )
      assert.equal(
        (
          await db.query<{ body: string }>(
            'select body from public.submission_comments where id = $1',
            [commentId],
          )
        ).rows[0]?.body,
        'Updated note.',
      )
      await asUser(outsider)
      await assert.rejects(
        db.query(
          `insert into public.submission_comments(submission_id, author_id, body)
           values ($1, $2, 'Nope')`,
          [submissionId, outsider],
        ),
      )
      await asUser(judge)
      await db.query('delete from public.submission_comments where id = $1', [
        commentId,
      ])
      assert.equal(
        (await db.query('select * from public.submission_comments')).rows
          .length,
        0,
      )
    })

    await t.test(
      'a score may carry two decimals but not leave the scale',
      async () => {
        await asUser(judge)
        const created = await db.query<{ id: string; score: string | null }>(
          `insert into public.submission_comments(submission_id, author_id, body, score)
         values ($1, $2, 'Fractional score.', 7.25) returning id, score`,
          [submissionId, judge],
        )
        assert.equal(created.rows[0]?.score, '7.25')
        await assert.rejects(
          db.query(
            `insert into public.submission_comments(submission_id, author_id, body, score)
           values ($1, $2, 'Too high.', 10.5)`,
            [submissionId, judge],
          ),
        )
        await db.query('delete from public.submission_comments where id = $1', [
          created.rows[0]!.id,
        ])
      },
    )

    await t.test('participants cannot read judge comments', async () => {
      await asUser(judge)
      await db.query(
        `insert into public.submission_comments(submission_id, author_id, body, score)
         values ($1, $2, 'Private score.', 7)`,
        [submissionId, judge],
      )
      await asUser(leader)
      assert.equal(
        (await db.query('select * from public.submission_comments')).rows
          .length,
        0,
      )
    })
  } finally {
    await db.close()
  }
})
