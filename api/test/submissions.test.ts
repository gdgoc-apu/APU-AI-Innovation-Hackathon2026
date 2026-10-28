import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {
  buildApp,
  MemoryFinaliseQueue,
  MemorySubmissionStore,
  OTHER_USER_ID,
  sessionToken,
  USER_ID,
} from './harness'

test('a team entry is read and saved through the API', async (t) => {
  const submissions = new MemorySubmissionStore()
  const app = await buildApp(undefined, undefined, submissions)
  const server = app.getHttpServer()
  const auth = { Authorization: `Bearer ${sessionToken()}` }
  const save = (body: object) =>
    request(server).put('/v1/submissions').set(auth).send(body)

  try {
    await t.test('a caller must be signed in', async () => {
      const response = await request(server).put('/v1/submissions').send({})
      assert.equal(response.status, 401)
    })

    await t.test('nothing is saved yet', async () => {
      const response = await request(server)
        .get('/v1/submissions/current')
        .set(auth)
      assert.equal(response.status, 200)
      assert.equal(response.body.submission, null)
    })

    await t.test('a bare draft saves without project fields', async () => {
      const response = await save({ team_name: 'Quiet Builders' })
      assert.equal(response.status, 200)
      assert.equal(response.body.submission.version, 1)
      assert.equal(response.body.submission.status, 'draft')
      assert.equal(response.body.submission.team_name, 'Quiet Builders')
      assert.equal(response.body.submission.project_title, '')
    })

    await t.test(
      'a stale version is a conflict, not an overwrite',
      async () => {
        const response = await save({ team_name: 'Late Tab', version: 0 })
        assert.equal(response.status, 409)
        assert.equal(response.body.code, 'conflict')
        assert.equal(
          response.body.message,
          'This entry changed in another tab. Reload your saved draft before trying again.',
        )
        assert.equal(submissions.entries.size, 1)
      },
    )

    await t.test('the current version saves and bumps forward', async () => {
      const response = await save({
        team_name: 'Quiet Builders',
        project_title: 'Let the queue breathe',
        track_id: 'campus',
        version: 1,
      })
      assert.equal(response.status, 200)
      assert.equal(response.body.submission.version, 2)
      assert.equal(response.body.submission.track_id, 'campus')
    })

    await t.test('a read returns what was saved', async () => {
      const response = await request(server)
        .get('/v1/submissions/current')
        .set(auth)
      assert.equal(response.status, 200)
      assert.equal(
        response.body.submission.project_title,
        'Let the queue breathe',
      )
    })

    await t.test(
      'a non-HTTPS link is refused with the shared sentence',
      async () => {
        const response = await save({
          team_name: 'Quiet Builders',
          project_title: 'Let the queue breathe',
          repository_url: 'http://git.example.com/x',
          version: 2,
        })
        assert.equal(response.status, 422)
        assert.equal(response.body.code, 'invalid_draft')
        assert.equal(
          response.body.message,
          'Repository must be an HTTPS link to GitHub, GitLab or Bitbucket, of at most 500 characters, without login credentials.',
        )
      },
    )

    await t.test('an over-long summary is refused', async () => {
      const response = await save({
        team_name: 'Quiet Builders',
        summary: 'x'.repeat(2001),
        version: 2,
      })
      assert.equal(response.status, 422)
      assert.equal(
        response.body.message,
        'Summary must be 2,000 characters or fewer.',
      )
    })

    await t.test('an unpublished challenge is refused', async () => {
      const response = await save({
        team_name: 'Quiet Builders',
        track_id: 'space',
        version: 2,
      })
      assert.equal(response.status, 422)
      assert.equal(
        response.body.message,
        'Choose one of the listed challenges.',
      )
    })

    await t.test(
      'a demo video must be a YouTube or Google Drive link',
      async () => {
        const rejected = await save({
          team_name: 'Quiet Builders',
          demo_url: 'https://vimeo.com/12345',
          version: 2,
        })
        assert.equal(rejected.status, 422)
        assert.equal(
          rejected.body.message,
          'Demo video link must be a YouTube or Google Drive link.',
        )

        const accepted = await save({
          team_name: 'Quiet Builders',
          demo_url: 'https://youtu.be/dQw4w9WgXcQ',
          version: 2,
        })
        assert.equal(accepted.status, 200)
        assert.equal(
          accepted.body.submission.demo_url,
          'https://youtu.be/dQw4w9WgXcQ',
        )
      },
    )

    await t.test(
      'a locked entry is a conflict, not a closed window',
      async () => {
        submissions.entries.get(USER_ID)!.status = 'submitted'
        const response = await save({ team_name: 'Quiet Builders', version: 3 })
        assert.equal(response.status, 409)
        assert.equal(response.body.code, 'locked')
        assert.equal(
          response.body.message,
          'This entry is already submitted, so it can no longer be changed.',
        )
        submissions.entries.get(USER_ID)!.status = 'draft'
      },
    )

    await t.test('a closed window refuses the save', async () => {
      submissions.closed = true
      const response = await save({ team_name: 'Too Late', version: 2 })
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'closed')
      submissions.closed = false
    })
    await t.test('a deck key from another prefix is refused', async () => {
      const response = await request(server)
        .post('/v1/submissions/deck')
        .set(auth)
        .send({ key: `${OTHER_USER_ID}/deck.pdf` })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_deck')
    })

    await t.test('a key that is not a PDF is refused', async () => {
      const response = await request(server)
        .post('/v1/submissions/deck')
        .set(auth)
        .send({ key: `${USER_ID}/deck.txt` })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_deck')
    })

    await t.test('the leader attaches a signed deck key', async () => {
      const response = await request(server)
        .post('/v1/submissions/deck')
        .set(auth)
        .send({ key: `${USER_ID}/deck.pdf` })
      assert.equal(response.status, 200)
      assert.equal(response.body.submission.deck_path, `${USER_ID}/deck.pdf`)
      assert.equal(response.body.submission.status, 'draft')
    })

    await t.test(
      'a leader who saved no draft yet attaches a deck, and the draft follows',
      async () => {
        assert.equal(submissions.entries.get(OTHER_USER_ID), undefined)
        const response = await request(server)
          .post('/v1/submissions/deck')
          .set({ Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` })
          .send({ key: `${OTHER_USER_ID}/deck.pdf` })
        assert.equal(response.status, 200)
        assert.equal(
          response.body.submission.deck_path,
          `${OTHER_USER_ID}/deck.pdf`,
        )
        assert.equal(response.body.submission.status, 'draft')
        assert.equal(response.body.submission.version, 1)
        const created = submissions.entries.get(OTHER_USER_ID)
        assert.equal(created?.owner_id, OTHER_USER_ID)
        assert.equal(created?.project_title, '')
      },
    )

    await t.test('a member cannot attach a deck', async () => {
      submissions.leader = false
      try {
        const response = await request(server)
          .post('/v1/submissions/deck')
          .set({ Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` })
          .send({ key: `${OTHER_USER_ID}/second.pdf` })
        assert.equal(response.status, 403)
        assert.equal(response.body.code, 'not_leader')
        assert.equal(
          response.body.message,
          'Only the team leader can attach the pitch deck.',
        )
        assert.equal(
          submissions.entries.get(OTHER_USER_ID)?.deck_path,
          `${OTHER_USER_ID}/deck.pdf`,
          'a refused member leaves the recorded deck alone',
        )
      } finally {
        submissions.leader = true
      }
    })
  } finally {
    await app.close()
  }
})

test('finalising answers the cheap questions before it queues anything', async (t) => {
  const submissions = new MemorySubmissionStore()
  const queue = new MemoryFinaliseQueue()
  const app = await buildApp(undefined, undefined, submissions, queue)
  const server = app.getHttpServer()
  const auth = { Authorization: `Bearer ${sessionToken()}` }
  const otherAuth = {
    Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}`,
  }
  const finalise = () =>
    request(server).post('/v1/submissions/finalise').set(auth)

  try {
    await t.test('a caller must be signed in', async () => {
      const response = await request(server).post('/v1/submissions/finalise')
      assert.equal(response.status, 401)
    })

    await t.test('a member cannot submit the leader entry', async () => {
      submissions.leader = false
      const response = await finalise()
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'not_leader')
      submissions.leader = true
    })

    await t.test('an entry without a deck is refused', async () => {
      await request(server)
        .put('/v1/submissions')
        .set(auth)
        .send({ team_name: 'Quiet Builders' })
      const response = await finalise()
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'deck_missing')
      assert.equal(queue.jobs.size, 0)
    })

    await t.test('a team of one is told how many more it needs', async () => {
      submissions.entries.get(USER_ID)!.deck_path = `${USER_ID}/deck.pdf`
      submissions.memberCount = 1
      const response = await finalise()
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'team_too_small')
      assert.match(response.body.message, /Invite 1 more/)
      assert.equal(queue.jobs.size, 0)
    })

    await t.test('a ready entry is accepted and queued', async () => {
      submissions.memberCount = 2
      const response = await finalise()
      assert.equal(response.status, 202)
      assert.equal(response.body.status, 'queued')
      assert.equal(typeof response.body.jobId, 'string')
      assert.equal(queue.jobs.size, 1)
      assert.equal(queue.jobs.get(response.body.jobId)?.userId, USER_ID)
    })

    await t.test('an already submitted entry is a conflict', async () => {
      await submissions.markSubmitted('', USER_ID, 1)
      const response = await finalise()
      assert.equal(response.status, 409)
      assert.equal(response.body.code, 'already_submitted')
    })

    await t.test(
      'only the caller who queued it can watch progress',
      async () => {
        queue.emitted = [
          { status: 'active', progress: null, error: null },
          { status: 'completed', progress: null, error: null },
        ]
        const forbidden = await request(server)
          .get('/v1/jobs/job-1/events')
          .set(otherAuth)
        assert.equal(forbidden.status, 403)
        assert.equal(forbidden.body.code, 'not_owner')

        const missing = await request(server)
          .get('/v1/jobs/job-9/events')
          .set(auth)
        assert.equal(missing.status, 404)
        assert.equal(missing.body.code, 'job_not_found')

        const streamed = await request(server)
          .get('/v1/jobs/job-1/events')
          .set(auth)
        assert.equal(streamed.status, 200)
        assert.match(streamed.text, /"status":"active"/)
        assert.match(streamed.text, /"status":"completed"/)
      },
    )
  } finally {
    await app.close()
  }
})
