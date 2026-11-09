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
