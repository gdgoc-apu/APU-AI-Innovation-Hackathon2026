import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import type { SubmissionFields } from '../../shared/portal/field-rules'
import type { ReviewEntry, RegistrationMember } from '../src/review/review'
import {
  buildApp,
  MemoryJudgeStore,
  MemoryReviewStore,
  OTHER_USER_ID,
  sessionToken,
  USER_ID,
} from './harness'

function submission(
  overrides: Partial<SubmissionFields> = {},
): SubmissionFields {
  return {
    id: 'submission-1',
    owner_id: USER_ID,
    team_name: 'Quiet Builders',
    project_title: 'Let the queue breathe',
    track_id: 'campus',
    summary: 'A summary that is long enough to satisfy the finalise rule.',
    repository_url: 'https://git.example.com/quiet',
    demo_url: '',
    website_url: '',
    deck_path: `${USER_ID}/deck.pdf`,
    status: 'draft',
    version: 1,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-02T00:00:00.000Z',
    submitted_at: null,
    ...overrides,
  }
}

function entry(
  teamName: string,
  status: 'draft' | 'submitted',
  id: string,
): ReviewEntry {
  return {
    submission: submission({ id, status }),
    teamName,
    trackId: 'campus',
    memberCount: 2,
    shortlist: null,
    scores: {
      staffScore: null,
      staffCount: 0,
      judgeScore: null,
      judgeCount: 0,
      organiserScore: null,
      organiserCount: 0,
    },
  }
}

function member(name: string, whatsapp: string): RegistrationMember {
  return {
    userId: `id-${name}`,
    icName: name,
    university: 'APU',
    course: 'Computer Science',
    studyYear: 2,
    whatsapp,
    resumePath: null,
    consentedAt: '2026-10-01T09:00:00.000Z',
  }
}

test('organisers review registrations, participants cannot', async (t) => {
  const review = new MemoryReviewStore()
  review.entryRows = [
    entry('Quiet Builders', 'draft', '11111111-1111-4111-8111-111111111111'),
    entry('Loud Ones', 'submitted', '22222222-2222-4222-8222-222222222222'),
  ]
  review.registrationsData = {
    teams: [
      {
        teamId: 'team-1',
        teamName: 'Loud Ones',
        trackId: 'campus',
        members: [member('Ada', '+60123456789')],
      },
    ],
    withoutTeam: [member('Lone', '+60199999999')],
  }
  const judge = new MemoryJudgeStore()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    review,
    judge,
  )
  const server = app.getHttpServer()
  const organiser = { Authorization: `Bearer ${sessionToken()}` }
  const participant = {
    Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}`,
  }

  try {
    await t.test(
      'a participant is refused, not shown an empty list',
      async () => {
        const response = await request(server)
          .get('/v1/review/entries')
          .set(participant)
        assert.equal(response.status, 403)
        assert.equal(response.body.code, 'not_organizer')
      },
    )

    await t.test('an organiser sees every entry with its team', async () => {
      const response = await request(server)
        .get('/v1/review/entries')
        .set(organiser)
      assert.equal(response.status, 200)
      assert.equal(response.body.total, 2)
      assert.equal(response.body.entries[0].teamName, 'Quiet Builders')
      assert.equal(response.body.entries[0].memberCount, 2)
    })

    await t.test('the status filter narrows the list', async () => {
      const response = await request(server)
        .get('/v1/review/entries?status=submitted')
        .set(organiser)
      assert.equal(response.status, 200)
      assert.equal(response.body.total, 1)
      assert.equal(response.body.entries[0].teamName, 'Loud Ones')
    })

    await t.test('paging reports the full total', async () => {
      const response = await request(server)
        .get('/v1/review/entries?limit=1&offset=1')
        .set(organiser)
      assert.equal(response.status, 200)
      assert.equal(response.body.total, 2)
      assert.equal(response.body.entries.length, 1)
    })

    await t.test(
      'the export groups members and keeps the teamless',
      async () => {
        const response = await request(server)
          .get('/v1/review/registrations')
          .set(organiser)
        assert.equal(response.status, 200)
        assert.equal(response.body.teams[0].teamName, 'Loud Ones')
        assert.equal(response.body.teams[0].members[0].whatsapp, '+60123456789')
        assert.equal(
          response.body.teams[0].members[0].consentedAt,
          '2026-10-01T09:00:00.000Z',
        )
        assert.equal(response.body.withoutTeam[0].icName, 'Lone')
      },
    )

    await t.test('a participant cannot read the export', async () => {
      const response = await request(server)
        .get('/v1/review/registrations')
        .set(participant)
      assert.equal(response.status, 403)
    })

    await t.test(
      'an organiser shortlists and un-shortlists, and the entry says so',
      async () => {
        const id = review.entryRows[1]!.submission.id

        const added = await request(server)
          .put(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(added.status, 200)
        assert.equal(added.body.source, 'organiser')
        assert.ok(added.body.at, 'a shortlisted entry says when')

        const again = await request(server)
          .put(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(again.status, 200)
        assert.equal(
          again.body.at,
          added.body.at,
          'a repeat add must leave the row it already found',
        )

        const listed = await request(server)
          .get('/v1/review/entries')
          .set(organiser)
        const listedEntry = listed.body.entries.find(
          (row: { submission: { id: string } }) => row.submission.id === id,
        )
        assert.deepEqual(listedEntry.shortlist, {
          source: 'organiser',
          at: added.body.at,
        })

        const removed = await request(server)
          .delete(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(removed.status, 204)
        assert.equal(removed.text, '')

        const twice = await request(server)
          .delete(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(twice.status, 204, 'a second delete is still no content')

        const after = await request(server)
          .get('/v1/review/entries')
          .set(organiser)
        const cleared = after.body.entries.find(
          (row: { submission: { id: string } }) => row.submission.id === id,
        )
        assert.equal(cleared.shortlist, null)
      },
    )

    await t.test('the entries carry served scores as numbers', async () => {
      review.entryRows[1]!.scores = {
        staffScore: 9.17,
        staffCount: 3,
        judgeScore: 9,
        judgeCount: 2,
        organiserScore: 9.5,
        organiserCount: 1,
      }

      const listed = await request(server)
        .get('/v1/review/entries')
        .set(organiser)
      const served = listed.body.entries.find(
        (row: { submission: { id: string } }) =>
          row.submission.id === review.entryRows[1]!.submission.id,
      )
      assert.deepEqual(served.scores, {
        staffScore: 9.17,
        staffCount: 3,
        judgeScore: 9,
        judgeCount: 2,
        organiserScore: 9.5,
        organiserCount: 1,
      })
      assert.equal(typeof served.scores.staffScore, 'number')
      assert.equal(typeof served.scores.judgeScore, 'number')
    })

    await t.test('only an organiser may shortlist', async () => {
      const id = review.entryRows[1]!.submission.id
      const judgeCaller = {
        Authorization: `Bearer ${sessionToken('judge-only-user')}`,
      }
      judge.judgeIds.add('judge-only-user')

      for (const caller of [participant, judgeCaller]) {
        assert.equal(
          (await request(server).put(`/v1/review/shortlist/${id}`).set(caller))
            .status,
          403,
        )
        assert.equal(
          (
            await request(server)
              .delete(`/v1/review/shortlist/${id}`)
              .set(caller)
          ).status,
          403,
        )
      }
    })

    await t.test('a draft or unknown entry is not shortlisted', async () => {
      for (const id of [
        review.entryRows[0]!.submission.id,
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'not-a-uuid',
      ]) {
        const added = await request(server)
          .put(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(added.status, 404, `${id} was shortlisted`)
        assert.equal(added.body.code, 'entry_not_found')

        const removed = await request(server)
          .delete(`/v1/review/shortlist/${id}`)
          .set(organiser)
        assert.equal(removed.status, 404)
      }
    })

    await t.test(
      'the settings round-trip with the auto-shortlist rule',
      async () => {
        review.minimumScores = 3

        const before = await request(server)
          .get('/v1/review/settings')
          .set(organiser)
        assert.equal(before.status, 200)
        assert.equal(before.body.submissionsOpen, true)
        assert.equal(before.body.autoShortlist.enabled, true)
        assert.equal(before.body.autoShortlist.threshold, 9)
        assert.equal(
          before.body.autoShortlist.minimumScores,
          3,
          'the score minimum is served by the store, not written into the API',
        )

        const saved = await request(server)
          .put('/v1/review/settings')
          .set(organiser)
          .send({
            submissionsOpen: false,
            deadline: '2026-11-08T15:59:00Z',
            autoShortlist: { enabled: false, threshold: 8.75 },
          })
        assert.equal(saved.status, 200)
        assert.equal(saved.body.submissionsOpen, false)
        assert.equal(saved.body.deadline, '2026-11-08T15:59:00.000Z')
        assert.equal(saved.body.autoShortlist.enabled, false)
        assert.equal(saved.body.autoShortlist.threshold, 8.75)
        assert.equal(saved.body.autoShortlist.minimumScores, 3)

        const cleared = await request(server)
          .put('/v1/review/settings')
          .set(organiser)
          .send({
            submissionsOpen: true,
            deadline: null,
            autoShortlist: { enabled: true, threshold: 10 },
          })
        assert.equal(cleared.status, 200)
        assert.equal(cleared.body.deadline, null)
        assert.equal(cleared.body.autoShortlist.threshold, 10)
      },
    )

    await t.test('a nonsense threshold is refused', async () => {
      for (const threshold of [undefined, 'high', 0.99, 10.01, 9.055, null]) {
        const response = await request(server)
          .put('/v1/review/settings')
          .set(organiser)
          .send({
            submissionsOpen: true,
            deadline: null,
            autoShortlist: { enabled: true, threshold },
          })
        assert.equal(
          response.status,
          422,
          `a threshold of ${String(threshold)} was accepted`,
        )
        assert.equal(
          response.body.problems?.[0]?.field,
          'autoShortlist.threshold',
        )
      }

      const missing = await request(server)
        .put('/v1/review/settings')
        .set(organiser)
        .send({ submissionsOpen: true, deadline: null })
      assert.equal(missing.status, 422)
      assert.equal(missing.body.problems?.[0]?.field, 'autoShortlist.threshold')

      const noSwitch = await request(server)
        .put('/v1/review/settings')
        .set(organiser)
        .send({
          submissionsOpen: true,
          deadline: null,
          autoShortlist: { threshold: 9 },
        })
      assert.equal(noSwitch.status, 422)
      assert.equal(noSwitch.body.problems?.[0]?.field, 'autoShortlist.enabled')
    })

    await t.test('a nonsense window is refused', async () => {
      const missing = await request(server)
        .put('/v1/review/settings')
        .set(organiser)
        .send({
          deadline: null,
          autoShortlist: { enabled: true, threshold: 9 },
        })
      assert.equal(missing.status, 422)
      assert.equal(missing.body.code, 'invalid_settings')

      const badDate = await request(server)
        .put('/v1/review/settings')
        .set(organiser)
        .send({
          submissionsOpen: true,
          deadline: 'next tuesday',
          autoShortlist: { enabled: true, threshold: 9 },
        })
      assert.equal(badDate.status, 422)
      assert.equal(
        badDate.body.message,
        'The deadline must be a date and time, or empty.',
      )
    })

    await t.test(
      'only an organiser reads or changes the settings',
      async () => {
        const judgeCaller = {
          Authorization: `Bearer ${sessionToken('judge-only-user')}`,
        }
        judge.judgeIds.add('judge-only-user')
        const outsider = {
          Authorization: `Bearer ${sessionToken('no-role-user')}`,
        }
        const body = {
          submissionsOpen: false,
          deadline: null,
          autoShortlist: { enabled: true, threshold: 9 },
        }

        for (const caller of [participant, judgeCaller, outsider]) {
          assert.equal(
            (await request(server).get('/v1/review/settings').set(caller))
              .status,
            403,
          )
          assert.equal(
            (
              await request(server)
                .put('/v1/review/settings')
                .set(caller)
                .send(body)
            ).status,
            403,
          )
        }
      },
    )

    await t.test('the old window path is gone', async () => {
      assert.equal(
        (await request(server).get('/v1/review/window').set(organiser)).status,
        404,
      )
      assert.equal(
        (
          await request(server)
            .put('/v1/review/window')
            .set(organiser)
            .send({ submissionsOpen: true, deadline: null })
        ).status,
        404,
      )
    })
  } finally {
    await app.close()
  }
})
