import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const leader = '11111111-1111-4111-8111-111111111111'
const member = '22222222-2222-4222-8222-222222222222'
const outsider = '33333333-3333-4333-8333-333333333333'
const legacy = '44444444-4444-4444-8444-444444444444'
const unprepared = '55555555-5555-4555-8555-555555555555'

test('team membership, leader authorization, invite lifecycle, and upgrade', async (t) => {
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
      insert into auth.users values('${leader}'),('${member}'),('${outsider}'),('${legacy}'),('${unprepared}');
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
    await db.query(
      `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
       select id, 'Test Participant', 'Asia Pacific University', 'Computer Science', 2, '+60123456789'
       from auth.users where id <> $1`,
      [unprepared],
    )
    await db.exec(`update public.portal_settings set submissions_open = true, deadline = '2099-01-01';
      insert into public.submissions(owner_id,team_name) values('${legacy}','Existing team');`)
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/teams.sql', import.meta.url),
        'utf8',
      ),
    )
    await db.exec(
      await readFile(
        new URL('../supabase/schemas/s3-files.sql', import.meta.url),
        'utf8',
      ),
    )
    async function asUser(id: string, anonymous = false) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false),set_config('request.jwt.claims',$2,false)`,
        [id, JSON.stringify({ is_anonymous: anonymous })],
      )
      await db.exec('set role authenticated')
    }
    async function scalar(sql: string, args: unknown[] = []) {
      return (await db.query<{ value: string }>(sql, args)).rows[0]!.value
    }
    let team = ''
    let token = ''
    const deck = `${leader}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`

    await t.test(
      'existing entries become teams without changing ownership or contents',
      async () => {
        await asUser(legacy)
        assert.equal(
          (
            await db.query<{ name: string }>(
              'select name from public.portal_teams',
            )
          ).rows[0]?.name,
          'Existing team',
        )
        assert.equal(
          (await db.query('select * from public.portal_team_members')).rows
            .length,
          1,
        )
        assert.equal(
          (
            await db.query<{ owner_id: string }>(
              'select owner_id from public.submissions',
            )
          ).rows[0]?.owner_id,
          legacy,
        )
      },
    )
    await t.test(
      'creating is atomic, unique per account, and cannot be spoofed through table writes',
      async () => {
        await asUser(leader)
        team = await scalar(
          `select public.portal_create_team('APU Builders','human') as value`,
        )
        await assert.rejects(
          db.exec(`select public.portal_create_team('Second team','campus')`),
        )
        await assert.rejects(
          db.query(
            'insert into public.portal_team_members(user_id,team_id) values($1,$2)',
            [member, team],
          ),
        )
        await db.query('insert into public.submissions(owner_id) values($1)', [
          leader,
        ])
        assert.equal(
          (
            await db.query<{ team_name: string }>(
              'select team_name from public.submissions',
            )
          ).rows[0]?.team_name,
          'APU Builders',
        )
        token = await scalar('select public.portal_rotate_invite() as value')
      },
    )
    await t.test(
      'invites are private, rotate, and reject invalid or expired tokens',
      async () => {
        await asUser(outsider)
        assert.equal(
          (await db.query('select * from public.portal_teams')).rows.length,
          0,
        )
        assert.equal(
          (await db.query('select * from public.portal_team_members')).rows
            .length,
          0,
        )
        await assert.rejects(
          db.exec('select * from portal_private.team_invites'),
        )
        await assert.rejects(db.exec('select public.portal_rotate_invite()'))
        await asUser(leader)
        const old = token
        token = await scalar('select public.portal_rotate_invite() as value')
        await asUser(member)
        await assert.rejects(
          db.query(`select public.portal_join_team($1)`, [old]),
        )
        await db.exec('reset role')
        await db.query(
          `update portal_private.team_invites set expires_at = '2000-01-01' where token=$1`,
          [token],
        )
        await asUser(member)
        await assert.rejects(
          db.query(`select public.portal_join_team($1)`, [token]),
        )
        await asUser(leader)
        token = await scalar('select public.portal_rotate_invite() as value')
      },
    )
    await t.test(
      'a leader can re-read the current invite and preview what a link joins',
      async () => {
        await asUser(leader)
        assert.equal(
          await scalar('select public.portal_current_invite() as value'),
          token,
        )
        const preview = await db.query<{ team_name: string; track_id: string }>(
          'select * from public.portal_invite_preview($1)',
          [token],
        )
        assert.equal(preview.rows[0]?.team_name, 'APU Builders')
        assert.equal(preview.rows[0]?.track_id, 'human')
        assert.equal(
          (await db.query('select * from public.portal_team_members')).rows
            .length,
          1,
        )
      },
    )
    await t.test(
      'only the leader reads the invite, and a dead link previews nothing',
      async () => {
        await asUser(member)
        await assert.rejects(db.exec('select public.portal_current_invite()'))
        assert.equal(
          (
            await db.query(
              'select * from public.portal_invite_preview(gen_random_uuid())',
            )
          ).rows.length,
          0,
        )
        await db.exec('reset role')
        await db.query(
          `update portal_private.team_invites set expires_at = '2000-01-01' where token = $1`,
          [token],
        )
        await asUser(member)
        assert.equal(
          (
            await db.query('select * from public.portal_invite_preview($1)', [
              token,
            ])
          ).rows.length,
          0,
        )
        await asUser(leader)
        token = await scalar('select public.portal_rotate_invite() as value')
      },
    )

    await t.test(
      'members see their roster and project but cannot edit, submit, invite, or upload',
      async () => {
        await asUser(member)
        assert.equal(
          await scalar(`select public.portal_join_team($1) as value`, [token]),
          team,
        )
        assert.equal(
          (await db.query('select * from public.portal_team_members')).rows
            .length,
          2,
        )
        assert.equal(
          (await db.query('select * from public.submissions')).rows.length,
          1,
        )
        assert.equal(
          (
            await db.exec(
              `update public.submissions set status='submitted' returning id`,
            )
          )[0]?.rows.length,
          0,
        )
        assert.equal(
          (
            await db.exec(
              `update public.submissions set summary='Tampered' returning id`,
            )
          )[0]?.rows.length,
          0,
        )
        await assert.rejects(
          db.query('insert into public.submissions(owner_id) values($1)', [
            member,
          ]),
        )
        await assert.rejects(db.exec('select public.portal_rotate_invite()'))
        await asUser(leader)
        await db.query(
          'update public.submissions set deck_path=$1 where owner_id=$2',
          [deck, leader],
        )
        await asUser(member)
        await asUser(outsider)
        assert.equal(
          (await db.query('select * from public.submissions')).rows.length,
          0,
        )
      },
    )
    await t.test(
      'members can leave before submission and lose access immediately',
      async () => {
        await asUser(member)
        await db.exec('select public.portal_leave_team()')
        assert.equal(
          (await db.query('select * from public.portal_team_members')).rows
            .length,
          0,
        )
        assert.equal(
          (await db.query('select * from public.submissions')).rows.length,
          0,
        )
        await db.query(`select public.portal_join_team($1)`, [token])
        await asUser(leader)
        await assert.rejects(db.exec('select public.portal_leave_team()'))
      },
    )
    await t.test(
      'leader finalizes and locks roster, invitations, project, and deck',
      async () => {
        await asUser(leader)
        await db.query(
          `update public.submissions set project_title='Campus AI',track_id='human',summary=$1,repository_url='https://github.com/apu/project',status='submitted' where owner_id=$2`,
          [
            'An AI prototype to help university students find and use campus services.',
            leader,
          ],
        )
        await assert.rejects(db.exec('select public.portal_rotate_invite()'))
        await asUser(member)
        await assert.rejects(db.exec('select public.portal_leave_team()'))
        assert.equal(
          (
            await db.query<{ status: string }>(
              'select status from public.submissions',
            )
          ).rows[0]?.status,
          'submitted',
        )
        await asUser(outsider)
        await assert.rejects(
          db.query(`select public.portal_join_team($1)`, [token]),
        )
      },
    )
    await t.test(
      'a participant without details cannot create or join a team',
      async () => {
        await asUser(unprepared)
        await assert.rejects(
          db.exec(`select public.portal_create_team('Late team','human')`),
        )
        await assert.rejects(
          db.query('select public.portal_join_team($1)', [token]),
        )
      },
    )
    await t.test('anonymous callers cannot create or join teams', async () => {
      await asUser(outsider, true)
      await assert.rejects(
        db.exec(`select public.portal_create_team('Bad team','human')`),
      )
      await assert.rejects(
        db.query(`select public.portal_join_team($1)`, [token]),
      )
      await db.exec('reset role; set role anon')
      await assert.rejects(
        db.exec(`select public.portal_create_team('Bad team','human')`),
      )
      await assert.rejects(db.exec('select * from public.portal_teams'))
    })
  } finally {
    await db.close()
  }
})
