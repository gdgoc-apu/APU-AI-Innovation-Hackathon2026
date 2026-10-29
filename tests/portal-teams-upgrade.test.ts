import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySchema, createPortalDatabase } from './portal-db.ts'

const leader = '11111111-1111-4111-8111-111111111111'
const member = '22222222-2222-4222-8222-222222222222'
const outsider = '33333333-3333-4333-8333-333333333333'
const unprepared = '55555555-5555-4555-8555-555555555555'
const newcomer = '77777777-7777-4777-8777-777777777777'
const profileless = '66666666-6666-4666-8666-666666666666'

// The captain-era teams schema as commit 0c3a743 created it. Function bodies are
// stubs because the upgrade replaces every one of them; the shape is what matters.
const captainSchema = `
  create schema portal_private;
  grant usage on schema portal_private to authenticated;

  create table public.portal_teams (
    id uuid primary key default gen_random_uuid(),
    leader_id uuid not null unique references auth.users(id) on delete restrict,
    name text not null check (char_length(btrim(name)) between 2 and 80),
    created_at timestamptz not null default statement_timestamp()
  );
  create table public.portal_team_members (
    user_id uuid primary key references auth.users(id) on delete restrict,
    team_id uuid not null references public.portal_teams(id) on delete cascade,
    display_name text not null check (char_length(btrim(display_name)) between 2 and 80),
    joined_at timestamptz not null default statement_timestamp()
  );
  create index portal_team_members_team_idx on public.portal_team_members(team_id);
  create table portal_private.team_invites (
    team_id uuid primary key references public.portal_teams(id) on delete cascade,
    token uuid not null unique default gen_random_uuid(),
    expires_at timestamptz not null default (statement_timestamp() + interval '7 days')
  );
  alter table public.portal_teams enable row level security;
  alter table public.portal_team_members enable row level security;
  alter table portal_private.team_invites enable row level security;
  revoke all on public.portal_teams, public.portal_team_members from public, anon, authenticated;
  grant select on public.portal_teams, public.portal_team_members to authenticated;

  create function portal_private.my_team() returns uuid
  language sql stable security definer set search_path = '' as $$
    select team_id from public.portal_team_members where user_id = (select auth.uid());
  $$;
  grant execute on function portal_private.my_team() to authenticated;

  create function portal_private.create_team(team_name text, member_name text) returns uuid
  language plpgsql security definer set search_path = '' as $$ begin return null; end; $$;
  create function portal_private.join_team(invite_token uuid, member_name text) returns uuid
  language plpgsql security definer set search_path = '' as $$ begin return null; end; $$;
  create function portal_private.rotate_invite() returns uuid
  language plpgsql security definer set search_path = '' as $$ begin return null; end; $$;
  create function portal_private.leave_team() returns void
  language plpgsql security definer set search_path = '' as $$ begin return; end; $$;
  create function public.portal_create_team(team_name text, member_name text) returns uuid
  language sql security invoker set search_path = '' as $$ select portal_private.create_team(team_name, member_name); $$;
  create function public.portal_join_team(invite_token uuid, member_name text) returns uuid
  language sql security invoker set search_path = '' as $$ select portal_private.join_team(invite_token, member_name); $$;
  create function public.portal_rotate_invite() returns uuid
  language sql security invoker set search_path = '' as $$ select portal_private.rotate_invite(); $$;
  create function public.portal_leave_team() returns void
  language sql security invoker set search_path = '' as $$ select portal_private.leave_team(); $$;
  grant execute on function public.portal_create_team(text,text), public.portal_join_team(uuid,text),
    public.portal_rotate_invite(), public.portal_leave_team() to authenticated;

  drop policy submissions_read on public.submissions;
  create policy submissions_read on public.submissions for select to authenticated using (true);
  create policy submission_team_leader on public.submissions as restrictive for all to authenticated
    using (true) with check (true);
  create function portal_private.guard_team_submission() returns trigger
  language plpgsql security definer set search_path = '' as $$ begin return new; end; $$;
  create trigger a_guard_team_submission before insert or update on public.submissions
    for each row execute function portal_private.guard_team_submission();
  create policy deck_team_read on storage.objects for select to authenticated using (true);
`

test('the captain-era schema upgrades to the profile-keyed schema', async (t) => {
  const { db, asUser, scalar } = await createPortalDatabase([
    leader,
    member,
    outsider,
    unprepared,
    newcomer,
    profileless,
  ])
  try {
    await applySchema(db, 'portal.sql')
    await applySchema(db, 'profiles.sql')
    await db.query(
      `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
       select id, 'Test Participant', 'Asia Pacific University', 'Computer Science', 2, '+60123456789'
       from auth.users where id not in ($1, $2)`,
      [unprepared, profileless],
    )
    await db.exec(captainSchema)
    const legacyTeam = await scalar(
      `insert into public.portal_teams(leader_id, name) values($1,'Existing team') returning id as value`,
      [leader],
    )
    await db.query(
      `insert into public.portal_team_members(user_id, team_id, display_name)
       values ($1,$3,'Team leader'), ($2,$3,'Nadia'), ($4,$3,'No profile')`,
      [leader, member, legacyTeam, unprepared],
    )
    const orphanTeam = await scalar(
      `insert into public.portal_teams(leader_id, name) values($1,'No profiles here') returning id as value`,
      [profileless],
    )
    await db.query(
      `insert into public.portal_team_members(user_id, team_id, display_name) values ($1,$2,'Ghost')`,
      [profileless, orphanTeam],
    )

    await applySchema(db, 'teams-upgrade.sql')
    await applySchema(db, 'institutions.sql')
    await applySchema(db, 'team-institution.sql')

    await t.test(
      'membership is keyed by profile and carries a track',
      async () => {
        const columns = await db.query<{ column_name: string }>(
          `select column_name from information_schema.columns
          where table_schema = 'public' and table_name = 'portal_team_members'`,
        )
        assert.deepEqual(columns.rows.map((row) => row.column_name).sort(), [
          'joined_at',
          'team_id',
          'user_id',
        ])
        assert.equal(
          await scalar(
            `select data_type as value from information_schema.columns
            where table_schema = 'public' and table_name = 'portal_teams'
              and column_name = 'track_id'`,
          ),
          'text',
        )
        assert.equal(
          await scalar(
            `select confrelid::regclass::text as value from pg_catalog.pg_constraint
            where conrelid = 'public.portal_team_members'::regclass and contype = 'f'
              and conkey = array[(select attnum from pg_catalog.pg_attribute
                                   where attrelid = 'public.portal_team_members'::regclass
                                     and attname = 'user_id')]`,
          ),
          'portal_profiles',
        )
      },
    )

    await t.test('the old team API is replaced by the new one', async () => {
      // The old and new create_team share the type signature (text, text), so the
      // parameter names are what distinguish them.
      assert.equal(
        await scalar(
          `select array_to_string(proargnames, ',') as value
             from pg_catalog.pg_proc
            where oid = to_regprocedure('public.portal_create_team(text,text)')`,
        ),
        'team_name,track_id',
      )
      assert.equal(
        await scalar(
          `select to_regprocedure('public.portal_join_team(uuid,text)')::text as value`,
        ),
        null,
      )
      for (const signature of [
        'public.portal_create_team(text,text)',
        'public.portal_join_team(uuid)',
        'public.portal_rotate_invite()',
        'public.portal_current_invite()',
        'public.portal_invite_preview(uuid)',
        'portal_private.invite_preview(uuid)',
        'portal_private.current_invite()',
      ]) {
        assert.notEqual(
          await scalar(`select to_regprocedure($1)::text as value`, [
            signature,
          ]),
          null,
          `${signature} should exist`,
        )
      }
    })

    await t.test(
      'a team survives while members without profiles are dropped',
      async () => {
        assert.equal(
          await scalar(
            `select name as value from public.portal_teams where id = $1`,
            [legacyTeam],
          ),
          'Existing team',
        )
        const remaining = await db.query<{ user_id: string }>(
          `select user_id from public.portal_team_members where team_id = $1 order by user_id`,
          [legacyTeam],
        )
        assert.deepEqual(
          remaining.rows.map((row) => row.user_id),
          [leader, member],
        )
      },
    )

    await t.test(
      'a team is dropped when nobody on it has a profile',
      async () => {
        assert.equal(
          await scalar(
            `select count(*)::text as value from public.portal_teams where id = $1`,
            [orphanTeam],
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text as value from public.portal_team_members where user_id = $1`,
            [profileless],
          ),
          '0',
        )
      },
    )

    await t.test('the upgraded invite flow works end to end', async () => {
      await asUser(leader)
      const token = await scalar(
        'select public.portal_rotate_invite() as value',
      )
      assert.equal(
        await scalar('select public.portal_current_invite() as value'),
        token,
      )
      const preview = await db.query<{
        team_name: string
        track_id: string
        institution: string
      }>('select * from public.portal_invite_preview($1)', [token])
      assert.deepEqual(preview.rows[0], {
        team_name: 'Existing team',
        track_id: '',
        institution: 'Asia Pacific University of Technology & Innovation (APU)',
      })

      await asUser(outsider)
      assert.equal(
        await scalar('select public.portal_join_team($1) as value', [token]),
        legacyTeam,
      )
      await asUser(leader)
      assert.equal(
        await scalar(
          `select count(*)::text as value from public.portal_team_members where team_id = $1`,
          [legacyTeam],
        ),
        '3',
      )
    })

    await t.test(
      'a participant from another institution cannot join the upgraded team',
      async () => {
        await asUser(newcomer)
        await db.query(
          'update public.portal_profiles set university = $1 where user_id = $2',
          ['Sunway University', newcomer],
        )
        await asUser(leader)
        const token = await scalar(
          'select public.portal_current_invite() as value',
        )
        await asUser(newcomer)
        await assert.rejects(
          db.query('select public.portal_join_team($1)', [token]),
          /This team is for participants from/,
        )
        await db.exec('reset role')
        assert.equal(
          await scalar(
            `select count(*)::text as value from public.portal_team_members where team_id = $1`,
            [legacyTeam],
          ),
          '3',
        )
      },
    )

    await t.test('a team is created with its problem statement', async () => {
      await asUser(newcomer)
      const created = await scalar(
        `select public.portal_create_team('Fresh team','campus') as value`,
      )
      assert.equal(
        await scalar(
          `select track_id as value from public.portal_teams where id = $1`,
          [created],
        ),
        'campus',
      )
    })

    await t.test('an unpublished track is refused', async () => {
      await db.exec('reset role')
      await assert.rejects(
        db.query(
          `insert into public.portal_teams(leader_id, name, track_id) values($1,'Bogus track','nonsense')`,
          [member],
        ),
      )
    })

    await t.test(
      'a participant without details cannot create or join a team',
      async () => {
        await asUser(unprepared)
        await assert.rejects(
          db.query(`select public.portal_create_team('No details','human')`),
          /Add your details before creating a team/,
        )
        await assert.rejects(
          db.query(
            `select public.portal_join_team('00000000-0000-0000-0000-000000000000')`,
          ),
          /Add your details before joining a team/,
        )
      },
    )
  } finally {
    await db.close()
  }
})
