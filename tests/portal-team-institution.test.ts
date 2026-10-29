import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySchema, createPortalDatabase } from './portal-db.ts'

const leader = '11111111-1111-4111-8111-111111111111'
const teammate = '22222222-2222-4222-8222-222222222222'
const rival = '33333333-3333-4333-8333-333333333333'
const legacyMember = '44444444-4444-4444-8444-444444444444'
const organizer = '66666666-6666-4666-8666-666666666666'

const apu = 'Asia Pacific University of Technology & Innovation (APU)'
const sunway = 'Sunway University'

test('a team takes members from one institution', async (t) => {
  const portal = await createPortalDatabase([
    leader,
    teammate,
    rival,
    legacyMember,
    organizer,
  ])
  const { db } = portal
  t.after(() => db.close())

  await applySchema(db, 'portal.sql')
  await applySchema(db, 'profiles.sql')
  await db.query(
    `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
     values ($1, 'Team Leader', 'Asia Pacific University', 'Computer Science', 2, '+60123456789'),
            ($2, 'Teammate', 'Asia Pacific University', 'Computer Science', 2, '+60123456780'),
            ($3, 'Rival Student', $5, 'Computer Science', 2, '+60123456781'),
            ($4, 'Old Member', 'Asia Pacific University', 'Computer Science', 2, '+60123456782')`,
    [leader, teammate, rival, legacyMember, sunway],
  )
  await applySchema(db, 'teams.sql')
  await applySchema(db, 'admin.sql')
  await applySchema(db, 'institutions.sql')
  await db.query('insert into public.portal_organizers(user_id) values($1)', [
    organizer,
  ])
  await applySchema(db, 'team-institution.sql')

  async function asUser(id: string, anonymous = false) {
    await db.exec('reset role')
    await db.query(
      `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
      [id, JSON.stringify({ is_anonymous: anonymous })],
    )
    await db.exec('set role authenticated')
  }

  await asUser(leader)
  await db.exec(`select public.portal_create_team('Alpha Builders','human')`)
  const token = await portal.scalar(
    'select public.portal_rotate_invite() as value',
  )

  const roster = async () => {
    await db.exec('reset role')
    const rows = await db.query<{ user_id: string }>(
      'select user_id from public.portal_team_members order by user_id',
    )
    return rows.rows.map((row) => row.user_id)
  }

  await t.test('the preview names the team institution', async () => {
    await asUser(rival)
    const preview = await db.query<{
      team_name: string
      track_id: string
      institution: string
    }>('select * from public.portal_invite_preview($1)', [token])
    assert.deepEqual(preview.rows[0], {
      team_name: 'Alpha Builders',
      track_id: 'human',
      institution: apu,
    })
  })

  await t.test(
    'a participant from another institution is refused and the roster is untouched',
    async () => {
      await asUser(rival)
      await assert.rejects(
        db.query('select public.portal_join_team($1)', [token]),
        /This team is for participants from/,
      )
      assert.deepEqual(await roster(), [leader])
    },
  )

  await t.test(
    'the refused invite still joins the right participant',
    async () => {
      await asUser(teammate)
      const joined = await db.query<{ team_id: string }>(
        'select public.portal_join_team($1) as team_id',
        [token],
      )
      assert.ok(joined.rows[0]!.team_id)
      assert.deepEqual(await roster(), [leader, teammate].sort())
    },
  )

  await t.test('a participant from the leader institution joins', async () => {
    await asUser(teammate)
    assert.equal(
      await portal.scalar(
        'select team_id as value from public.portal_team_members where user_id = $1',
        [teammate],
      ),
      await portal.scalar(
        'select id as value from public.portal_teams where leader_id = $1',
        [leader],
      ),
    )
  })

  await t.test('a team member cannot change their institution', async () => {
    await asUser(teammate)
    await assert.rejects(
      db.query(
        'update public.portal_profiles set university = $1 where user_id = $2',
        ['AIMST University', teammate],
      ),
      /Leave your team before changing your institution/,
    )
    await db.exec('reset role')
    assert.equal(
      await portal.scalar(
        'select university as value from public.portal_profiles where user_id = $1',
        [teammate],
      ),
      apu,
    )
  })

  await t.test('a team member still edits their other details', async () => {
    await asUser(teammate)
    await db.query(
      'update public.portal_profiles set course = $1, study_year = 3 where user_id = $2',
      ['Software Engineering', teammate],
    )
    await db.exec('reset role')
    assert.equal(
      await portal.scalar(
        'select course as value from public.portal_profiles where user_id = $1',
        [teammate],
      ),
      'Software Engineering',
    )
  })

  await t.test('the leader is locked the same way', async () => {
    await asUser(leader)
    await assert.rejects(
      db.query(
        'update public.portal_profiles set university = $1 where user_id = $2',
        ['AIMST University', leader],
      ),
      /Leave your team before changing your institution/,
    )
  })

  await t.test(
    'a participant who is not on a team changes institution freely',
    async () => {
      await asUser(rival)
      await db.query(
        'update public.portal_profiles set university = $1 where user_id = $2',
        ['AIMST University', rival],
      )
      await db.exec('reset role')
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [rival],
        ),
        'AIMST University',
      )
    },
  )

  await t.test(
    'an organiser can correct a member institution and it is recorded',
    async () => {
      await asUser(organizer)
      await db.query(
        `select public.portal_admin_update_profile($1, 'Old Member', $2, 'Computer Science', 2, '+60123456782')`,
        [legacyMember, 'AIMST University'],
      )
      await db.exec('reset role')
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [legacyMember],
        ),
        'AIMST University',
      )
      assert.equal(
        await portal.scalar(
          'select count(*)::text as value from public.portal_admin_actions where actor_id = $1 and target_user_id = $2',
          [organizer, legacyMember],
        ),
        '1',
      )
    },
  )

  await t.test(
    'a participant who leaves the team can change institution again',
    async () => {
      await asUser(teammate)
      await db.query('select public.portal_leave_team()')
      await asUser(teammate)
      await db.query(
        'update public.portal_profiles set university = $1 where user_id = $2',
        ['Sunway University', teammate],
      )
      await db.exec('reset role')
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [teammate],
        ),
        'Sunway University',
      )
    },
  )

  await t.test(
    'a participant cannot use the organiser correction',
    async () => {
      await asUser(legacyMember)
      await assert.rejects(
        db.query(
          `select public.portal_admin_update_profile($1, 'Old Member', $2, 'Computer Science', 2, '+60123456782')`,
          [legacyMember, 'AIMST University'],
        ),
        /Only organisers can manage registrations/,
      )
    },
  )

  await t.test('a roster that was already mixed keeps working', async () => {
    await db.exec('reset role')
    await db.query(
      `insert into public.portal_team_members (user_id, team_id)
         select $1, id from public.portal_teams where leader_id = $2`,
      [legacyMember, leader],
    )
    await asUser(legacyMember)
    const team = await db.query<{ name: string }>(
      `select t.name from public.portal_teams t
         join public.portal_team_members m on m.team_id = t.id
         where m.user_id = $1`,
      [legacyMember],
    )
    assert.equal(team.rows[0]?.name, 'Alpha Builders')
  })
})
