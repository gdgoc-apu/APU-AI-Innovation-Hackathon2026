import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySchema, createPortalDatabase } from './portal-db.ts'

const captainBots = '11111111-1111-4111-8111-111111111111'
const captainCrew = '22222222-2222-4222-8222-222222222222'
const captainBuilders = '33333333-3333-4333-8333-333333333333'
const captainData = '44444444-4444-4444-8444-444444444444'
const organiser = '55555555-5555-4555-8555-555555555555'
const otherOrganiser = '66666666-6666-4666-8666-666666666666'
const judge = '77777777-7777-4777-8777-777777777777'
const otherJudge = '88888888-8888-4888-8888-888888888888'
const outsider = '99999999-9999-4999-8999-999999999999'

const schemaFiles = [
  'portal.sql',
  'profiles.sql',
  'teams.sql',
  'judges.sql',
  's3-files.sql',
  'score-precision.sql',
  'shortlist.sql',
] as const

type ShortlistRow = {
  submission_id: string
  source: string
  shortlisted_by: string | null
}

type RankedRow = {
  submission_id: string
  team_name: string
  source: string
  staff_score: string | null
  staff_count: number
  judge_score: string | null
  judge_count: number
  organiser_score: string | null
  organiser_count: number
}

test('the shortlist records organiser decisions and follows the auto rule', async (t) => {
  const portal = await createPortalDatabase([
    captainBots,
    captainCrew,
    captainBuilders,
    captainData,
    organiser,
    otherOrganiser,
    judge,
    otherJudge,
    outsider,
  ])
  const db = portal.db

  try {
    for (const file of schemaFiles) await applySchema(db, file)

    await db.exec(
      `update public.portal_settings set submissions_open = true, deadline = '2099-01-01T00:00:00Z'`,
    )
    for (const captain of [
      captainBots,
      captainCrew,
      captainBuilders,
      captainData,
    ])
      await db.query(
        `insert into public.portal_profiles(user_id, ic_name, university, course, study_year, whatsapp)
         values ($1, 'Staff Test', 'Asia Pacific University', 'Computer Science', 2, '+60123456789')`,
        [captain],
      )
    await db.exec(
      `insert into public.portal_organizers(user_id) values ('${organiser}'), ('${otherOrganiser}')`,
    )
    await db.exec(
      `insert into public.portal_judges(user_id) values ('${judge}'), ('${otherJudge}')`,
    )

    async function submit(
      captain: string,
      team: string,
      title: string,
    ): Promise<string> {
      await portal.asUser(captain)
      await db.query('select public.portal_create_team($1, $2)', [
        team,
        'campus',
      ])
      await db.query(
        `insert into public.submissions(owner_id, project_title, track_id, summary, repository_url)
         values ($1, $2, 'campus', $3, 'https://github.com/example/entry')`,
        [captain, title, 'A'.repeat(60)],
      )
      const submitted = await db.query<{ id: string }>(
        `update public.submissions set deck_path = $1, status = 'submitted'
         where owner_id = $2 returning id`,
        [`${captain}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`, captain],
      )
      return submitted.rows[0]!.id
    }

    async function score(
      author: string,
      submissionId: string,
      value: number,
    ): Promise<void> {
      await portal.asUser(author)
      await db.query(
        `insert into public.submission_comments(submission_id, author_id, body, score)
         values ($1, $2, 'Note from staff.', $3)
         on conflict (submission_id, author_id)
         do update set body = excluded.body, score = excluded.score`,
        [submissionId, author, value],
      )
    }

    async function shortlist(): Promise<ShortlistRow[]> {
      await db.exec('reset role')
      return (
        await db.query<ShortlistRow>(
          'select submission_id, source, shortlisted_by from public.submission_shortlist order by submission_id',
        )
      ).rows
    }

    async function shortlistFor(submissionId: string): Promise<ShortlistRow[]> {
      return (await shortlist()).filter(
        (row) => row.submission_id === submissionId,
      )
    }

    const bots = await submit(captainBots, 'Beta Bots', 'Bot project')
    const crew = await submit(captainCrew, 'Campus Crew', 'Campus project')
    const builders = await submit(
      captainBuilders,
      'Alpha Builders',
      'Builder project',
    )
    const data = await submit(captainData, 'Delta Data', 'Data project')

    await t.test(
      'only organisers write it and only staff read it',
      async () => {
        await portal.asUser(judge)
        await assert.rejects(
          db.query(
            `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
           values ($1, 'organiser', $2)`,
            [bots, judge],
          ),
          'a judge may not shortlist',
        )
        assert.equal(
          (await db.query('select * from public.submission_shortlist')).rows
            .length,
          0,
        )

        await portal.asUser(outsider)
        assert.equal(
          (await db.query('select * from public.submission_shortlist')).rows
            .length,
          0,
        )
        await assert.rejects(
          db.query(
            `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
           values ($1, 'organiser', $2)`,
            [bots, outsider],
          ),
        )

        await portal.asUser(organiser)
        await assert.rejects(
          db.query(
            `insert into public.submission_shortlist(submission_id, source)
           values ($1, 'auto')`,
            [bots],
          ),
          'an organiser may not claim an automatic row',
        )
        await assert.rejects(
          db.query(
            `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
           values ($1, 'organiser', $2)`,
            [bots, otherOrganiser],
          ),
          'an organiser may not shortlist as somebody else',
        )
        await db.query(
          `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
         values ($1, 'organiser', $2)`,
          [bots, organiser],
        )
        assert.equal((await shortlistFor(bots)).length, 1)

        const untouched = (
          await db.query<{ owner_id: string; status: string }>(
            'select owner_id, status from public.submissions where id = $1',
            [bots],
          )
        ).rows[0]
        assert.deepEqual(
          untouched,
          { owner_id: captainBots, status: 'submitted' },
          'shortlisting must not touch who owns the entry or its status',
        )

        await portal.asUser(judge)
        assert.equal(
          (await db.query('select * from public.submission_shortlist')).rows
            .length,
          1,
          'a judge reads the shortlist',
        )
        await db.query(
          'delete from public.submission_shortlist where submission_id = $1',
          [bots],
        )
        assert.equal(
          (await shortlistFor(bots)).length,
          1,
          'a judge may not remove a shortlist row',
        )

        await portal.asUser(organiser)
        await db.query(
          'delete from public.submission_shortlist where submission_id = $1',
          [bots],
        )
        await db.query(
          'delete from public.submission_shortlist where submission_id = $1',
          [bots],
        )
        assert.equal((await shortlistFor(bots)).length, 0)
      },
    )

    await t.test(
      'the auto rule needs two scores and a mean strictly above the threshold',
      async () => {
        assert.equal(
          await portal.scalar(
            'select public.portal_shortlist_min_scores()::text as value',
          ),
          '2',
        )

        // Four staff hold a role here, so the staff mean is the points scored divided by four.
        await db.exec(
          'update public.portal_settings set auto_shortlist_threshold = 4.50',
        )
        await score(organiser, data, 8.5)
        assert.equal(
          (await shortlistFor(data)).length,
          0,
          'one score is not enough',
        )

        await score(judge, data, 9.5)
        assert.equal(
          (await shortlistFor(data)).length,
          0,
          'a mean of exactly the threshold is not above it',
        )

        await score(judge, data, 9.6)
        const added = await shortlistFor(data)
        assert.equal(added.length, 1)
        assert.equal(added[0]?.source, 'auto')
        assert.equal(added[0]?.shortlisted_by, null)

        await score(judge, data, 5)
        assert.equal(
          (await shortlistFor(data)).length,
          0,
          'falling below the threshold removes an automatic row',
        )
      },
    )

    await t.test('an organiser row outlives the auto rule', async () => {
      await portal.asUser(organiser)
      await db.query(
        `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
         values ($1, 'organiser', $2)`,
        [data, organiser],
      )

      await score(judge, data, 10)
      assert.equal((await shortlistFor(data))[0]?.source, 'organiser')
      await score(judge, data, 2)
      assert.equal((await shortlistFor(data)).length, 1)
      assert.equal((await shortlistFor(data))[0]?.source, 'organiser')

      await portal.asUser(organiser)
      await db.query(
        'delete from public.submission_shortlist where submission_id = $1',
        [data],
      )
      assert.equal((await shortlistFor(data)).length, 0)
    })

    await t.test('a settings change re-applies the rule', async () => {
      await score(organiser, data, 8.5)
      await score(judge, data, 8.5)
      assert.equal((await shortlistFor(data)).length, 0)

      await portal.asUser(organiser)
      await db.query(
        `update public.portal_settings set auto_shortlist_threshold = 4.20`,
      )
      assert.equal(
        (await shortlistFor(data)).length,
        1,
        'lowering the threshold shortlists a qualified entry',
      )

      await db.query(
        `update public.portal_settings set auto_shortlist_threshold = 9.00`,
      )
      assert.equal((await shortlistFor(data)).length, 0)

      await db.query(
        `update public.portal_settings
         set auto_shortlist = false, auto_shortlist_threshold = 4.20`,
      )
      await score(judge, data, 9.9)
      assert.equal(
        (await shortlistFor(data)).length,
        0,
        'switching the rule off stops additions',
      )

      await db.query('update public.portal_settings set auto_shortlist = true')
      assert.equal(
        (await shortlistFor(data)).length,
        1,
        'switching the rule on re-applies it',
      )
    })

    await t.test('only a submitted entry can stay shortlisted', async () => {
      await db.exec('reset role')
      await db.exec(
        'alter table public.submissions disable trigger guard_submission, disable trigger a_guard_team_submission',
      )
      await db.query(
        `update public.submissions set status = 'draft' where id = $1`,
        [data],
      )
      assert.equal(
        (await shortlistFor(data)).length,
        0,
        'leaving the submitted state clears the row',
      )

      await portal.asUser(organiser)
      await assert.rejects(
        db.query(
          `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
           values ($1, 'organiser', $2)`,
          [data, organiser],
        ),
        'a draft cannot be shortlisted',
      )

      await db.exec('reset role')
      await db.query(
        `update public.submissions set status = 'submitted' where id = $1`,
        [data],
      )
      await db.exec(
        'alter table public.submissions enable trigger guard_submission, enable trigger a_guard_team_submission',
      )
    })

    await t.test(
      'the ranked read orders by judge then organiser then team',
      async () => {
        await db.exec('reset role')
        await db.exec('delete from public.submission_comments')
        await db.exec('delete from public.submission_shortlist')
        await portal.asUser(organiser)
        for (const id of [bots, crew, builders, data])
          await db.query(
            `insert into public.submission_shortlist(submission_id, source, shortlisted_by)
           values ($1, 'organiser', $2)`,
            [id, organiser],
          )

        await score(judge, bots, 9)
        await score(otherJudge, bots, 9)
        await score(organiser, bots, 9.5)
        await score(judge, crew, 9)
        await score(otherJudge, crew, 9)
        await score(organiser, crew, 9.5)
        await score(judge, builders, 8)
        await score(otherJudge, builders, 8)
        await score(organiser, builders, 5)
        await score(organiser, data, 10)

        await db.exec('reset role')
        await portal.asUser(judge)
        const ranked = (
          await db.query<RankedRow>(
            `select submission_id, team_name, shortlist_source as source, staff_score, staff_count,
                  judge_score, judge_count, organiser_score, organiser_count
           from public.portal_shortlist_ranked()`,
          )
        ).rows
        assert.deepEqual(
          ranked.map((row) => row.team_name),
          ['Beta Bots', 'Campus Crew', 'Alpha Builders', 'Delta Data'],
          'judge mean first, organiser mean as the tie-break, team name last, unmarked last',
        )
        assert.equal(ranked[0]?.staff_score, '6.88')
        assert.equal(ranked[0]?.staff_count, 3)
        assert.equal(ranked[0]?.judge_score, '9.00')
        assert.equal(ranked[0]?.judge_count, 2)
        assert.equal(ranked[0]?.organiser_score, '4.75')
        assert.equal(ranked[0]?.organiser_count, 1)
        assert.equal(ranked[3]?.judge_count, 0)

        await portal.asUser(outsider)
        assert.equal(
          (await db.query('select * from public.portal_shortlist_ranked()'))
            .rows.length,
          0,
          'a participant reads no ranking',
        )
      },
    )

    await t.test(
      'the entry scores answer for several entries at once, staff only',
      async () => {
        const ids = `{${[builders, data].join(',')}}`
        await portal.asUser(organiser)
        const rows = (
          await db.query<Record<string, string | number | null>>(
            'select * from public.portal_entry_scores($1::uuid[])',
            [ids],
          )
        ).rows
        assert.equal(rows.length, 2)

        const builder = rows.find((row) => row.submission_id === builders)!
        assert.equal(builder.staff_score, '5.25')
        assert.equal(builder.staff_count, 3)
        assert.equal(builder.judge_score, '8.00')
        assert.equal(builder.judge_count, 2)
        assert.equal(builder.organiser_score, '2.50')
        assert.equal(builder.organiser_count, 1)

        const onlyOrganiser = rows.find((row) => row.submission_id === data)!
        assert.equal(onlyOrganiser.staff_score, '2.50')
        assert.equal(onlyOrganiser.judge_score, null)
        assert.equal(onlyOrganiser.judge_count, 0)

        assert.equal(
          (
            await db.query(
              'select * from public.portal_entry_scores($1::uuid[])',
              ['{}'],
            )
          ).rows.length,
          0,
          'asking about no entries asks about nothing',
        )

        await portal.asUser(outsider)
        assert.equal(
          (
            await db.query(
              'select * from public.portal_entry_scores($1::uuid[])',
              [ids],
            )
          ).rows.length,
          0,
          'a participant reads no served scores',
        )
      },
    )

    await t.test(
      'deleting a submission removes its shortlist row',
      async () => {
        await db.exec('reset role')
        assert.equal((await shortlistFor(builders)).length, 1)
        await db.query('delete from public.submissions where id = $1', [
          builders,
        ])
        assert.equal((await shortlistFor(builders)).length, 0)
      },
    )
  } finally {
    await db.close()
  }
})
