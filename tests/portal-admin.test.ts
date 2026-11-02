import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const organiser = '33333333-3333-4333-8333-333333333333'
const leaderA = '11111111-1111-4111-8111-111111111111'
const memberA1 = '22222222-2222-4222-8222-222222222222'
const memberA2 = '44444444-4444-4444-8444-444444444444'
const leaderB = '55555555-5555-4555-8555-555555555555'
const memberB1 = '66666666-6666-4666-8666-666666666666'
const leaderC = '77777777-7777-4777-8777-777777777777'
const memberC1 = '88888888-8888-4888-8888-888888888888'
const solo = '99999999-9999-4999-8999-999999999999'
const alphaDeck = `${leaderA}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`

type RosterMember = {
  userId: string
  email: string | null
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  resumePath: string | null
  consentedAt: string
  isLeader: boolean
}
type RosterGroup = {
  teamId: string | null
  teamName: string
  trackId: string
  entryStatus: 'draft' | 'submitted' | null
  memberCount: number
  members: RosterMember[]
}
type RosterPage = {
  groups: RosterGroup[]
  totalGroups: number
  totalTeams: number
  totalMembers: number
  withoutTeamTotal: number
}

test('organiser administration of participants and teams', async (t) => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema public, auth, storage to authenticated, anon;
      grant select, insert, update, delete on storage.objects to authenticated;
      insert into auth.users select unnest(array[
        '${organiser}','${leaderA}','${memberA1}','${memberA2}','${leaderB}',
        '${memberB1}','${leaderC}','${memberC1}','${solo}'
      ]::uuid[]);
    `)
    for (const name of ['portal.sql', 'profiles.sql']) await apply(name)

    await db.exec(`
      insert into auth.users(id) select ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 30) g;
      insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
      select id,
        case
          when id = '${leaderA}' then 'Leader A'
          when id = '${memberA1}' then 'Member A1'
          when id = '${memberA2}' then 'Member A2'
          when id = '${leaderB}' then 'Leader B'
          when id = '${memberB1}' then 'Member B1'
          when id = '${leaderC}' then 'Leader C'
          when id = '${memberC1}' then 'Member C1'
          when id = '${solo}' then 'Solo One'
          else 'Lone ' || right(id::text, 2)
        end,
        'APU', 'Computer Science', 2,
        case when id = '${solo}' then '+60111111111' else '+601234567' || right(id::text, 2) end
      from auth.users where id <> '${organiser}';
      update auth.users u set email = lower(replace(p.ic_name, ' ', '.')) || '@example.com'
      from public.portal_profiles p where p.user_id = u.id;
      update auth.users set email = 'organiser@example.com' where id = '${organiser}';
      insert into public.portal_organizers values ('${organiser}');
      update public.portal_settings set submissions_open = true, deadline = '2099-01-01';
      insert into public.submissions (owner_id, team_name, project_title, track_id, summary, repository_url, deck_path, status, submitted_at)
      values
        ('${leaderA}', 'Alpha Builders', '', '', '', '', '${alphaDeck}', 'draft', null),
        ('${leaderB}', 'Beta Works', 'Beta entry', 'open',
         'A summary long enough to satisfy the finalise rule for the beta team entry.',
         'https://git.example.com/beta', '${leaderB}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.pdf',
         'submitted', statement_timestamp());
    `)
    await apply('teams.sql')
    await db.exec(`
      update public.portal_teams set track_id = 'campus' where leader_id = '${leaderA}';
      update public.portal_teams set track_id = 'open' where leader_id = '${leaderB}';
      insert into public.portal_team_members (user_id, team_id)
        values ('${memberA1}', (select id from public.portal_teams where leader_id = '${leaderA}')),
               ('${memberA2}', (select id from public.portal_teams where leader_id = '${leaderA}')),
               ('${memberB1}', (select id from public.portal_teams where leader_id = '${leaderB}'));
      insert into public.portal_teams (leader_id, name, track_id) values ('${leaderC}', 'Gamma Lab', 'human');
      insert into public.portal_team_members (user_id, team_id)
        values ('${leaderC}', (select id from public.portal_teams where leader_id = '${leaderC}')),
               ('${memberC1}', (select id from public.portal_teams where leader_id = '${leaderC}'));
    `)
    await apply('admin.sql')
    await apply('participant-email.sql')
    await apply('roster-filters.sql')
    await apply('roster-member-page.sql')
    await apply('s3-files.sql')

    const submittedRow = await scalar(
      `select to_jsonb(s)::text from public.submissions s where owner_id = '${leaderB}'`,
    )

    async function apply(name: string) {
      await db.exec(
        await readFile(
          new URL(`../supabase/schemas/${name}`, import.meta.url),
          'utf8',
        ),
      )
    }

    async function asUser(id: string) {
      await db.exec('reset role')
      await db.query(
        `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
        [id, JSON.stringify({ is_anonymous: false })],
      )
      await db.exec('set role authenticated')
    }

    async function asAnonymous() {
      await db.exec('reset role')
      await db.exec('set role anon')
    }

    async function scalar(sql: string, args: unknown[] = []) {
      const rows = (await db.query(sql, args)).rows as Record<string, unknown>[]
      const first = rows[0]
      return first === undefined ? '' : String(Object.values(first)[0])
    }

    async function refuses(run: Promise<unknown>, code: string) {
      await assert.rejects(run, (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        assert.ok(
          message.includes(`${code}:`),
          `expected a ${code} refusal, got: ${message}`,
        )
        return true
      })
    }

    type RosterFilters = {
      onTeam?: 'any' | 'yes' | 'no'
      minSize?: number | null
      maxSize?: number | null
      leadersOnly?: boolean
      entryStatus?: 'any' | 'none' | 'draft' | 'submitted'
      trackId?: string | null
    }

    async function roster(
      query = '',
      groupLimit = 10,
      groupOffset = 0,
      memberLimit = 25,
      filters: RosterFilters = {},
      memberOffset = 0,
    ): Promise<RosterPage> {
      const {
        onTeam = 'any',
        minSize = null,
        maxSize = null,
        leadersOnly = false,
        entryStatus = 'any',
        trackId = null,
      } = filters
      const result = await db.query<{ value: RosterPage }>(
        'select public.portal_admin_roster($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) as value',
        [
          query,
          groupLimit,
          groupOffset,
          memberLimit,
          memberOffset,
          onTeam,
          minSize,
          maxSize,
          leadersOnly,
          entryStatus,
          trackId,
        ],
      )
      return result.rows[0]!.value
    }

    const admin = (name: string, args: unknown[]) =>
      db.query(
        `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(', ')})`,
        args,
      )

    await asUser(organiser)
    let alphaId = ''
    let betaId = ''
    let gammaId = ''

    await t.test('the roster groups by team, ordered by name', async () => {
      const page = await roster()
      assert.deepEqual(
        page.groups.map((group) => group.teamName),
        ['Alpha Builders', 'Beta Works', 'Gamma Lab', 'No team yet'],
      )
      assert.equal(page.totalTeams, 3)
      assert.equal(page.totalGroups, 4)
      assert.equal(page.totalMembers, 3 + 2 + 2 + 31)
      assert.equal(page.withoutTeamTotal, 31)
      alphaId = page.groups[0]!.teamId!
      betaId = page.groups[1]!.teamId!
      gammaId = page.groups[2]!.teamId!
      assert.equal(page.groups[0]!.trackId, 'campus')
      assert.equal(page.groups[0]!.entryStatus, 'draft')
      assert.equal(page.groups[1]!.entryStatus, 'submitted')
      assert.equal(page.groups[2]!.entryStatus, null)
      assert.equal(page.groups[3]!.entryStatus, null)
      assert.equal(page.groups[0]!.memberCount, 3)
      assert.equal(page.groups[0]!.members[0]!.icName, 'Leader A')
      assert.equal(page.groups[0]!.members[0]!.email, 'leader.a@example.com')
      assert.equal(page.groups[0]!.members[0]!.isLeader, true)
      assert.equal(
        page.groups[0]!.members.filter((member) => member.isLeader).length,
        1,
      )
    })

    await t.test(
      'the teamless group is capped with its true total',
      async () => {
        const page = await roster('', 10, 0, 25)
        const tagless = page.groups.at(-1)!
        assert.equal(tagless.teamName, 'No team yet')
        assert.equal(tagless.members.length, 25)
        assert.equal(tagless.memberCount, 31)
      },
    )

    await t.test('a page never splits a team', async () => {
      const sizes = [3, 2, 2, 31]
      const names = ['Alpha Builders', 'Beta Works', 'Gamma Lab', 'No team yet']
      for (const [offset, name] of names.entries()) {
        const page = await roster('', 1, offset, 25)
        assert.equal(page.groups.length, 1)
        assert.equal(page.groups[0]!.teamName, name)
        assert.equal(page.groups[0]!.memberCount, sizes[offset])
      }
      const beyond = await roster('', 1, 4, 25)
      assert.deepEqual(beyond.groups, [])
    })

    await t.test(
      'searching narrows teams by name and by any member',
      async () => {
        const byTeamName = await roster('alph')
        assert.deepEqual(
          byTeamName.groups.map((group) => group.teamName),
          ['Alpha Builders'],
        )
        assert.equal(byTeamName.totalTeams, 1)

        const byMemberName = await roster('member b1')
        assert.equal(byMemberName.groups.length, 1)
        assert.equal(byMemberName.groups[0]!.teamName, 'Beta Works')
        assert.equal(byMemberName.groups[0]!.members.length, 2)

        const byUniversity = await roster('apu')
        assert.equal(byUniversity.totalTeams, 3)

        const byCourse = await roster('computer sci')
        assert.equal(byCourse.totalTeams, 3)
      },
    )

    await t.test('a WhatsApp search ignores the leading plus', async () => {
      for (const term of ['60123456701', '+60123456701']) {
        const page = await roster(term)
        assert.equal(page.totalTeams, 0, `searching ${term}`)
        assert.equal(page.withoutTeamTotal, 1, `searching ${term}`)
        assert.equal(page.groups[0]!.members[0]!.icName, 'Lone 01')
      }
    })

    await t.test('a search finds a participant by their address', async () => {
      const page = await roster('member.a1@example')
      assert.equal(page.totalTeams, 1)
      assert.equal(page.groups[0]!.teamName, 'Alpha Builders')
      assert.equal(page.groups[0]!.members[1]!.icName, 'Member A1')
    })

    await t.test('pattern characters are matched literally', async () => {
      const page = await roster('%')
      assert.deepEqual(page.groups, [])
      assert.equal(page.totalGroups, 0)
      const underscore = await roster('_')
      assert.deepEqual(underscore.groups, [])
      const quote = await roster("'")
      assert.deepEqual(quote.groups, [])
    })

    await t.test('the roster filters by team membership', async () => {
      const teamsOnly = await roster('', 10, 0, 25, { onTeam: 'yes' })
      assert.deepEqual(
        teamsOnly.groups.map((group) => group.teamName),
        ['Alpha Builders', 'Beta Works', 'Gamma Lab'],
      )
      assert.equal(teamsOnly.withoutTeamTotal, 0)
      assert.equal(teamsOnly.totalGroups, 3)
      assert.equal(teamsOnly.totalMembers, 7)

      const teamlessOnly = await roster('', 10, 0, 25, { onTeam: 'no' })
      assert.deepEqual(
        teamlessOnly.groups.map((group) => group.teamName),
        ['No team yet'],
      )
      assert.equal(teamlessOnly.totalTeams, 0)
      assert.equal(teamlessOnly.totalGroups, 1)
      assert.equal(teamlessOnly.withoutTeamTotal, 31)
    })

    await t.test('the roster filters teams by size', async () => {
      const atLeastThree = await roster('', 10, 0, 25, { minSize: 3 })
      assert.deepEqual(
        atLeastThree.groups.map((group) => group.teamName),
        ['Alpha Builders', 'No team yet'],
      )
      assert.equal(atLeastThree.totalTeams, 1)

      const atMostTwo = await roster('', 10, 0, 25, { maxSize: 2 })
      assert.deepEqual(
        atMostTwo.groups.map((group) => group.teamName),
        ['Beta Works', 'Gamma Lab', 'No team yet'],
      )
      assert.equal(atMostTwo.totalTeams, 2)

      const exactlyTwo = await roster('', 10, 0, 25, {
        minSize: 2,
        maxSize: 2,
      })
      assert.deepEqual(
        exactlyTwo.groups.map((group) => group.teamName),
        ['Beta Works', 'Gamma Lab', 'No team yet'],
      )
    })

    await t.test(
      'leaders only lists one row per team and keeps the true size',
      async () => {
        const page = await roster('', 10, 0, 25, { leadersOnly: true })
        assert.deepEqual(
          page.groups.map((group) => group.teamName),
          ['Alpha Builders', 'Beta Works', 'Gamma Lab'],
        )
        assert.deepEqual(
          page.groups.map((group) => group.memberCount),
          [3, 2, 2],
        )
        for (const group of page.groups) {
          assert.equal(group.members.length, 1, group.teamName)
          assert.equal(group.members[0]!.isLeader, true, group.teamName)
        }
        assert.equal(page.totalMembers, 3)
        assert.equal(page.withoutTeamTotal, 0)
        assert.equal(page.totalGroups, 3)
      },
    )

    await t.test('a size filter is not changed by leaders only', async () => {
      const page = await roster('', 10, 0, 25, {
        minSize: 3,
        leadersOnly: true,
      })
      assert.deepEqual(
        page.groups.map((group) => group.teamName),
        ['Alpha Builders'],
      )
      assert.equal(page.groups[0]!.members.length, 1)
      assert.equal(page.groups[0]!.memberCount, 3)
    })

    await t.test('the roster filters by entry status', async () => {
      const none = await roster('', 10, 0, 25, { entryStatus: 'none' })
      assert.deepEqual(
        none.groups.map((group) => group.teamName),
        ['Gamma Lab'],
      )
      assert.equal(none.withoutTeamTotal, 0)

      const draft = await roster('', 10, 0, 25, { entryStatus: 'draft' })
      assert.deepEqual(
        draft.groups.map((group) => group.teamName),
        ['Alpha Builders'],
      )

      const submitted = await roster('', 10, 0, 25, {
        entryStatus: 'submitted',
      })
      assert.deepEqual(
        submitted.groups.map((group) => group.teamName),
        ['Beta Works'],
      )
    })

    await t.test('the roster filters by the problem statement', async () => {
      const campus = await roster('', 10, 0, 25, { trackId: 'campus' })
      assert.deepEqual(
        campus.groups.map((group) => group.teamName),
        ['Alpha Builders'],
      )
      assert.equal(campus.groups[0]!.trackId, 'campus')

      const missing = await roster('', 10, 0, 25, { trackId: 'nobody' })
      assert.deepEqual(missing.groups, [])

      await db.exec('reset role')
      await db.exec(
        `update public.portal_teams set track_id = '' where name = 'Gamma Lab'`,
      )
      const unchosen = await roster('', 10, 0, 25, { trackId: '' })
      assert.deepEqual(
        unchosen.groups.map((group) => group.teamName),
        ['Gamma Lab'],
      )
      await db.exec(
        `update public.portal_teams set track_id = 'human' where name = 'Gamma Lab'`,
      )
      await asUser(organiser)
    })

    await t.test(
      'a filter value outside its vocabulary behaves like the default',
      async () => {
        const unknown: RosterFilters[] = [
          { onTeam: 'maybe' as 'yes' },
          { entryStatus: 'pending' as 'draft' },
        ]
        for (const filters of unknown) {
          const page = await roster('', 10, 0, 25, filters)
          assert.equal(page.totalGroups, 4, JSON.stringify(filters))
          assert.equal(page.totalTeams, 3, JSON.stringify(filters))
        }
      },
    )

    await t.test('filters compose with the search', async () => {
      const byMember = await roster('member b1', 10, 0, 25, {
        onTeam: 'yes',
        entryStatus: 'submitted',
      })
      assert.deepEqual(
        byMember.groups.map((group) => group.teamName),
        ['Beta Works'],
      )

      const teamless = await roster('lone', 10, 0, 25, { onTeam: 'no' })
      assert.equal(teamless.withoutTeamTotal, 30)
      assert.equal(teamless.groups[0]!.members.length, 25)
    })

    await t.test(
      'the teamless group lists past the old member cap',
      async () => {
        const page = await roster('', 10, 0, 40)
        assert.equal(page.groups.at(-1)!.members.length, 31)
      },
    )

    await t.test('the teamless group pages from a member offset', async () => {
      const head = await roster('', 10, 0, 25)
      const tail = await roster('', 10, 0, 25, {}, 25)
      const teamlessHead = head.groups.at(-1)!
      const teamlessTail = tail.groups.at(-1)!
      assert.equal(teamlessHead.members.length, 25)
      assert.equal(teamlessTail.members.length, 6)
      assert.equal(
        teamlessTail.memberCount,
        31,
        'a page of the group still reports the whole group',
      )
      const names = [
        ...head.groups.at(-1)!.members,
        ...teamlessTail.members,
      ].map((member) => member.icName)
      assert.equal(
        new Set(names).size,
        31,
        'the two pages hold 31 different people, with nothing repeated or skipped',
      )
    })

    await t.test('a participant sees only their own rows', async () => {
      await asUser(leaderA)
      const page = await roster()
      assert.equal(page.groups.length, 1)
      assert.equal(page.groups[0]!.teamName, 'Alpha Builders')
      assert.equal(page.groups[0]!.members.length, 3)
      assert.equal(page.groups[0]!.members[0]!.email, 'leader.a@example.com')
      // A teammate's address is not theirs to read, so it comes back empty.
      assert.equal(page.groups[0]!.members[1]!.email, null)
      assert.equal(page.totalTeams, 1)
      assert.equal(page.withoutTeamTotal, 0)

      await asUser(solo)
      const teamlessPage = await roster()
      assert.equal(teamlessPage.totalTeams, 0)
      assert.equal(teamlessPage.withoutTeamTotal, 1)
      assert.equal(teamlessPage.groups[0]!.members[0]!.icName, 'Solo One')
      await asUser(organiser)
    })

    await t.test(
      'an organiser corrects a participant, and one audit row lands',
      async () => {
        await admin('portal_admin_update_profile', [
          solo,
          'Solo One Corrected',
          'APU',
          'Software Engineering',
          3,
          '+60111111111',
        ])
        const row = await db.query<{
          ic_name: string
          course: string
          study_year: number
        }>(
          'select ic_name, course, study_year from public.portal_profiles where user_id = $1',
          [solo],
        )
        assert.equal(row.rows[0]!.ic_name, 'Solo One Corrected')
        assert.equal(row.rows[0]!.course, 'Software Engineering')
        assert.equal(row.rows[0]!.study_year, 3)
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_admin_actions
           where action = 'update_participant' and actor_id = '${organiser}' and target_user_id = '${solo}'`,
          ),
          '1',
        )
        const detail = await scalar(
          `select (detail->'before'->>'ic_name') from public.portal_admin_actions
         where action = 'update_participant' and target_user_id = '${solo}'`,
        )
        assert.equal(detail, 'Solo One')
      },
    )

    await t.test(
      'a participant and an anonymous caller change nothing',
      async () => {
        await asUser(solo)
        await refuses(
          admin('portal_admin_update_profile', [
            solo,
            'Hacked',
            'APU',
            'CS',
            1,
            '+60111111111',
          ]),
          'not_organizer',
        )
        await asAnonymous()
        await assert.rejects(
          admin('portal_admin_update_profile', [
            solo,
            'Hacked',
            'APU',
            'CS',
            1,
            '+60111111111',
          ]),
        )
        await asUser(organiser)
        assert.equal(
          await scalar(
            `select ic_name from public.portal_profiles where user_id = '${solo}'`,
          ),
          'Solo One Corrected',
        )
      },
    )

    await t.test(
      'an organiser creates a team around a teamless leader',
      async () => {
        await admin('portal_admin_create_team', ['Delta Crew', 'campus', solo])
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_teams where name = 'Delta Crew' and leader_id = '${solo}'`,
          ),
          '1',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_team_members where user_id = '${solo}'`,
          ),
          '1',
        )
        await refuses(
          admin('portal_admin_create_team', ['Delta Two', 'campus', solo]),
          'already_on_team',
        )
        await refuses(
          admin('portal_admin_create_team', [
            'Ghost Team',
            'campus',
            '00000000-0000-4000-8000-0000000000ff',
          ]),
          'participant_not_found',
        )
      },
    )

    await t.test(
      'moving a participant between teams is one change',
      async () => {
        await admin('portal_admin_set_member_team', [betaId, memberA2, 5])
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_team_members where user_id = '${memberA2}'`,
          ),
          '1',
        )
        assert.equal(
          await scalar(
            `select team_id::text from public.portal_team_members where user_id = '${memberA2}'`,
          ),
          betaId,
        )
        // Beta Works has submitted, and the submission row is untouched by a roster correction.
        assert.equal(
          await scalar(
            `select to_jsonb(s)::text from public.submissions s where owner_id = '${leaderB}'`,
          ),
          submittedRow,
        )
      },
    )

    await t.test('membership refusals are named', async () => {
      await refuses(
        admin('portal_admin_set_member_team', [betaId, memberC1, 3]),
        'team_full',
      )
      await refuses(
        admin('portal_admin_set_member_team', [gammaId, leaderB, 5]),
        'leader_locked',
      )
      await refuses(
        admin('portal_admin_set_member_team', [alphaId, memberA1, 5]),
        'already_on_team',
      )
      await refuses(
        admin('portal_admin_set_team_leader', [betaId, memberB1]),
        'entry_exists',
      )
      await refuses(
        admin('portal_admin_set_team_leader', [gammaId, memberA1]),
        'not_a_member',
      )
      await refuses(
        admin('portal_admin_set_member_team', [
          `00000000-0000-4000-8000-0000000000ff`,
          memberA1,
          5,
        ]),
        'team_not_found',
      )
    })

    await t.test(
      'removing a member keeps the registration and the account',
      async () => {
        await admin('portal_admin_remove_member', [betaId, memberA2])
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_team_members where user_id = '${memberA2}'`,
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_profiles where user_id = '${memberA2}'`,
          ),
          '1',
        )
        await refuses(
          admin('portal_admin_remove_member', [betaId, leaderB]),
          'leader_locked',
        )
        await refuses(
          admin('portal_admin_remove_member', [betaId, memberA2]),
          'participant_not_found',
        )
      },
    )

    await t.test('a team is handed to one of its own members', async () => {
      await admin('portal_admin_set_team_leader', [gammaId, memberC1])
      assert.equal(
        await scalar(
          `select leader_id::text from public.portal_teams where id = '${gammaId}'`,
        ),
        memberC1,
      )
      await asUser(memberC1)
      const page = await roster()
      assert.equal(page.groups[0]!.teamName, 'Gamma Lab')
      assert.equal(
        page.groups[0]!.members.find((member) => member.userId === leaderC)
          ?.isLeader,
        false,
      )
      assert.equal(
        page.groups[0]!.members.find((member) => member.userId === memberC1)
          ?.isLeader,
        true,
      )
      await asUser(organiser)
    })

    await t.test(
      'renaming a submitted team leaves its submission row identical',
      async () => {
        await admin('portal_admin_update_team', [
          betaId,
          'Beta Works Renamed',
          'campus',
        ])
        assert.equal(
          await scalar(
            `select name from public.portal_teams where id = '${betaId}'`,
          ),
          'Beta Works Renamed',
        )
        assert.equal(
          await scalar(
            `select track_id from public.portal_teams where id = '${betaId}'`,
          ),
          'campus',
        )
        assert.equal(
          await scalar(
            `select to_jsonb(s)::text from public.submissions s where owner_id = '${leaderB}'`,
          ),
          submittedRow,
        )
      },
    )

    await t.test(
      'a draft entry is discarded and its deck reported',
      async () => {
        const deck = await scalar(
          `select public.portal_admin_discard_entry('${alphaId}')`,
        )
        assert.equal(deck, alphaDeck)
        assert.equal(
          await scalar(
            `select count(*)::text from public.submissions where owner_id = '${leaderA}'`,
          ),
          '0',
        )
        await refuses(
          admin('portal_admin_discard_entry', [betaId]),
          'submitted_entry',
        )
      },
    )

    await t.test(
      'a team with a submitted entry cannot be deleted',
      async () => {
        await refuses(
          admin('portal_admin_delete_team', [betaId]),
          'submitted_entry',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_teams where id = '${betaId}'`,
          ),
          '1',
        )
      },
    )

    await t.test(
      'deleting a team removes its memberships, not its members',
      async () => {
        await admin('portal_admin_delete_team', [alphaId])
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_teams where id = '${alphaId}'`,
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_team_members where user_id in ('${leaderA}','${memberA1}','${memberA2}')`,
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_profiles where user_id in ('${leaderA}','${memberA1}','${memberA2}')`,
          ),
          '3',
        )
      },
    )

    await t.test(
      'deleting a registration refuses a submitted leader',
      async () => {
        await refuses(
          admin('portal_admin_delete_profile', [leaderB]),
          'submitted_entry',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_profiles where user_id = '${leaderB}'`,
          ),
          '1',
        )
      },
    )

    await t.test(
      'deleting a registration takes its team and draft with it',
      async () => {
        await admin('portal_admin_delete_profile', [solo])
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_profiles where user_id = '${solo}'`,
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_teams where leader_id = '${solo}'`,
          ),
          '0',
        )
        assert.equal(
          await scalar(
            `select count(*)::text from public.portal_admin_actions where action = 'delete_participant' and target_user_id = '${solo}'`,
          ),
          '1',
        )
      },
    )

    await t.test('every accepted write left one audit row', async () => {
      const actions = await db.query<{ action: string; total: number }>(
        'select action, count(*)::int as total from public.portal_admin_actions group by action order by action',
      )
      assert.deepEqual(
        actions.rows.map((row) => row.action),
        [
          'change_leader',
          'create_team',
          'delete_participant',
          'delete_team',
          'discard_entry',
          'remove_member',
          'set_member_team',
          'update_participant',
          'update_team',
        ],
      )
      for (const row of actions.rows)
        assert.ok(row.total >= 1, `${row.action} recorded no audit row`)
    })

    await t.test('the audit table is organiser-only', async () => {
      await asUser(leaderA)
      assert.equal(
        await scalar('select count(*)::text from public.portal_admin_actions'),
        '0',
      )
      let refused = false
      try {
        await db.query(
          `insert into public.portal_admin_actions (actor_id, action) values ('${leaderA}', 'forged')`,
        )
      } catch {
        refused = true
      }
      assert.ok(refused, 'a participant could append an audit row')
    })
  } finally {
    await db.close()
  }
})
