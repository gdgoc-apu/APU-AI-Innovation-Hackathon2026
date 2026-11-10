import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import type { SubmissionFields } from '../../shared/portal/field-rules'
import type { JudgeProject } from '../src/judge/judge'
import {
  buildApp,
  MemoryJudgeStore,
  OTHER_USER_ID,
  sessionToken,
  USER_ID,
} from './harness'

function project(overrides: Partial<SubmissionFields> = {}): JudgeProject {
  const submission: SubmissionFields = {
    id: 'submission-1',
    owner_id: OTHER_USER_ID,
    team_name: 'Quiet Builders',
    project_title: 'Let the queue breathe',
    track_id: 'campus',
    summary: 'A summary that is long enough to satisfy the finalise rule.',
    repository_url: 'https://git.example.com/quiet',
    demo_url: '',
    website_url: '',
    deck_path: `${OTHER_USER_ID}/deck.pdf`,
    status: 'submitted',
    version: 3,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-02T00:00:00.000Z',
    submitted_at: '2026-10-02T00:00:00.000Z',
    ...overrides,
  }
  return {
    submission,
    teamName: 'Quiet Builders',
    trackId: 'campus',
    myReview: null,
    shortlist: { source: 'auto', at: '2026-10-03T00:00:00.000Z' },
    scores: {
      staffScore: 9,
      staffCount: 2,
      judgeScore: 9,
      judgeCount: 1,
      organiserScore: 9,
      organiserCount: 1,
    },
  }
}

/** A ranked entry as the schema would serve it: team name, means and a judge mark. */
function ranked(
  teamName: string,
  id: string,
  scores: Partial<JudgeProject['scores']> = {},
): JudgeProject {
  return {
    ...project({ id, team_name: teamName }),
    teamName,
    scores: { ...project().scores, ...scores },
  }
}

test('judges score submitted projects, participants cannot', async (t) => {
  const judge = new MemoryJudgeStore()
  judge.projectRows = [project()]
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    judge,
  )
  const server = app.getHttpServer()
  const asJudge = { Authorization: `Bearer ${sessionToken(USER_ID)}` }
  const asOther = { Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` }

  try {
    await t.test('a participant is refused the workspace', async () => {
      const response = await request(server)
        .get('/v1/judge/projects')
        .set(asOther)
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'not_judge')
    })

    await t.test(
      'a judge sees submitted projects with their own review',
      async () => {
        const response = await request(server)
          .get('/v1/judge/projects')
          .set(asJudge)
        assert.equal(response.status, 200)
        assert.equal(response.body[0].teamName, 'Quiet Builders')
        assert.equal(response.body[0].myReview, null)
      },
    )

    await t.test('a review is written once and revised in place', async () => {
      const first = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asJudge)
        .send({ body: 'Clear thinking, thin prototype.', score: 7 })
      assert.equal(first.status, 200)
      assert.equal(first.body.review.score, 7)

      const revised = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asJudge)
        .send({ body: 'On reflection the prototype is stronger.', score: 8 })
      assert.equal(revised.status, 200)
      assert.equal(judge.reviewRows.length, 1)
      assert.equal(
        revised.body.review.body,
        'On reflection the prototype is stronger.',
      )

      const listed = await request(server)
        .get('/v1/judge/projects')
        .set(asJudge)
      assert.equal(listed.body[0].myReview.score, 8)
    })

    await t.test('a score is optional', async () => {
      const response = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asJudge)
        .send({ body: 'Note without a number.' })
      assert.equal(response.status, 200)
      assert.equal(response.body.review.score, null)
    })

    await t.test(
      'a judge on the team cannot score their own entry',
      async () => {
        judge.teamLeader = OTHER_USER_ID
        const response = await request(server)
          .put('/v1/judge/reviews/submission-1')
          .set(asJudge)
          .send({ body: 'Trying to score my own team.', score: 10 })
        assert.equal(response.status, 403)
        assert.equal(response.body.code, 'own_team')
        judge.teamLeader = null
      },
    )

    await t.test(
      'an empty note and an out-of-range score are refused',
      async () => {
        const empty = await request(server)
          .put('/v1/judge/reviews/submission-1')
          .set(asJudge)
          .send({ body: '   ' })
        assert.equal(empty.status, 422)
        assert.equal(empty.body.code, 'invalid_review')

        const tooHigh = await request(server)
          .put('/v1/judge/reviews/submission-1')
          .set(asJudge)
          .send({ body: 'Fine work.', score: 10.5 })
        assert.equal(tooHigh.status, 422)
      },
    )

    await t.test('a score may carry two decimals', async () => {
      const fractional = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asJudge)
        .send({ body: 'Fine margins.', score: 7.256 })
      assert.equal(fractional.status, 200)
      assert.equal(fractional.body.review.score, 7.26)

      const nonsense = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asJudge)
        .send({ body: 'Fine margins.', score: '7abc' })
      assert.equal(nonsense.status, 422)
      assert.equal(nonsense.body.code, 'invalid_review')
    })

    await t.test('an unknown project is not judged', async () => {
      const response = await request(server)
        .put('/v1/judge/reviews/not-a-project')
        .set(asJudge)
        .send({ body: 'Ghost entry.', score: 5 })
      assert.equal(response.status, 404)
      assert.equal(response.body.code, 'project_not_found')
    })

    await t.test('an organiser reviews an entry with a score', async () => {
      judge.organiserIds.add(OTHER_USER_ID)
      try {
        const response = await request(server)
          .put('/v1/judge/reviews/submission-1')
          .set(asOther)
          .send({ body: 'Strong demo, thin on the cost model.', score: 9 })
        assert.equal(response.status, 200)
        assert.equal(
          response.body.review.body,
          'Strong demo, thin on the cost model.',
        )
        assert.equal(response.body.review.score, 9)

        judge.teamLeader = OTHER_USER_ID
        const ownTeam = await request(server)
          .put('/v1/judge/reviews/submission-1')
          .set(asOther)
          .send({ body: 'Commenting on the entry my own team wrote.' })
        assert.equal(ownTeam.status, 403)
        assert.equal(ownTeam.body.code, 'own_team')
        judge.teamLeader = null
      } finally {
        judge.organiserIds.delete(OTHER_USER_ID)
        judge.reviewRows = judge.reviewRows.filter(
          (row) => row.authorId !== OTHER_USER_ID,
        )
      }

      const stranger = await request(server)
        .put('/v1/judge/reviews/submission-1')
        .set(asOther)
        .send({ body: 'Not a member of staff.' })
      assert.equal(stranger.status, 403)
      assert.equal(stranger.body.code, 'not_allowed')
    })

    await t.test(
      'participants never read another author notes, organisers read all',
      async () => {
        const participant = await request(server)
          .get('/v1/judge/reviews')
          .set(asOther)
        assert.equal(participant.status, 200)
        assert.equal(participant.body.length, 0)

        judge.organiserIds.add(USER_ID)
        const organiser = await request(server)
          .get('/v1/judge/reviews')
          .set(asJudge)
        assert.equal(organiser.status, 200)
        assert.equal(organiser.body.length, 1)
      },
    )
  } finally {
    await app.close()
  }
})

test('the queue is the shortlist, not every submission', async (t) => {
  const judge = new MemoryJudgeStore()
  judge.projectRows = [
    project({ id: '11111111-1111-4111-8111-111111111111' }),
    {
      ...project({
        id: '22222222-2222-4222-8222-222222222222',
        team_name: 'Every Entry',
      }),
      shortlist: null,
    },
  ]
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    judge,
  )
  const server = app.getHttpServer()
  const asJudge = { Authorization: `Bearer ${sessionToken(USER_ID)}` }
  const asOrganiser = { Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` }

  try {
    await t.test('an unshortlisted entry is not in the queue', async () => {
      const response = await request(server)
        .get('/v1/judge/projects')
        .set(asJudge)
      assert.equal(response.status, 200)
      assert.equal(response.body.length, 1)
      assert.equal(response.body[0].teamName, 'Quiet Builders')
      assert.deepEqual(response.body[0].shortlist, {
        source: 'auto',
        at: '2026-10-03T00:00:00.000Z',
      })
      assert.deepEqual(response.body[0].scores, {
        staffScore: 9,
        staffCount: 2,
        judgeScore: 9,
        judgeCount: 1,
        organiserScore: 9,
        organiserCount: 1,
      })
    })

    await t.test('an empty shortlist is an empty queue', async () => {
      judge.projectRows = judge.projectRows.map((entry) => ({
        ...entry,
        shortlist: null,
      }))
      const response = await request(server)
        .get('/v1/judge/projects')
        .set(asJudge)
      assert.equal(response.status, 200)
      assert.deepEqual(response.body, [])
    })

    await t.test('an organiser alone is still refused the queue', async () => {
      judge.organiserIds.add(OTHER_USER_ID)
      const response = await request(server)
        .get('/v1/judge/projects')
        .set(asOrganiser)
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'not_judge')
      assert.equal(
        response.body.message,
        'Only judges can open the judging workspace.',
      )
    })
  } finally {
    await app.close()
  }
})

test('the top five is the marked shortlist, capped and in served order', async (t) => {
  const judge = new MemoryJudgeStore()
  judge.projectRows = [
    ranked('Second Best', '22222222-2222-4222-8222-222222222222', {
      judgeScore: 8.5,
    }),
    ranked('Best', '33333333-3333-4333-8333-333333333333', {
      judgeScore: 9.5,
    }),
    ranked('Tied On Everything', '44444444-4444-4444-8444-444444444444', {
      judgeScore: 8.5,
    }),
    ranked('Fourth', '55555555-5555-4555-8555-555555555555', {
      judgeScore: 8,
    }),
    ranked('Fifth', '66666666-6666-4666-8666-666666666666', {
      judgeScore: 7.5,
    }),
    ranked('Sixth', '77777777-7777-4777-8777-777777777777', {
      judgeScore: 7,
    }),
    ranked('Organiser Favourite', '88888888-8888-4888-8888-888888888888', {
      judgeScore: null,
      judgeCount: 0,
      organiserScore: 10,
    }),
  ]
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    judge,
  )
  const server = app.getHttpServer()
  const asJudge = { Authorization: `Bearer ${sessionToken(USER_ID)}` }
  const asOther = { Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` }

  try {
    await t.test('a judge reads five entries and the counts', async () => {
      const response = await request(server)
        .get('/v1/judge/top-five')
        .set(asJudge)
      assert.equal(response.status, 200)
      assert.equal(response.body.entries.length, 5)
      assert.equal(response.body.shortlistedCount, 7)
      assert.equal(response.body.markedCount, 6)
      assert.deepEqual(
        response.body.entries.map((entry: JudgeProject) => entry.teamName),
        ['Second Best', 'Best', 'Tied On Everything', 'Fourth', 'Fifth'],
        'the served order is kept, not sorted again',
      )
      assert.equal(response.body.entries[0].scores.judgeScore, 8.5)
      assert.equal(
        response.body.entries[0].submission.project_title,
        'Let the queue breathe',
      )
    })

    await t.test('an entry with no judge score is never ranked', async () => {
      const response = await request(server)
        .get('/v1/judge/top-five')
        .set(asJudge)
      const teams = response.body.entries.map(
        (entry: JudgeProject) => entry.teamName,
      )
      assert.ok(!teams.includes('Organiser Favourite'))
    })

    await t.test('an organiser reads the same five', async () => {
      judge.organiserIds.add(OTHER_USER_ID)
      const response = await request(server)
        .get('/v1/judge/top-five')
        .set(asOther)
      assert.equal(response.status, 200)
      assert.equal(response.body.entries.length, 5)
      assert.equal(response.body.markedCount, 6)
    })

    await t.test('a participant is refused the ranked read', async () => {
      judge.organiserIds.delete(OTHER_USER_ID)
      const response = await request(server)
        .get('/v1/judge/top-five')
        .set(asOther)
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'not_allowed')
    })
  } finally {
    await app.close()
  }
})
