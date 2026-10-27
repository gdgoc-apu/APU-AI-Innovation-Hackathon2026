import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { buildApp, MemorySubmissionStore, sessionToken } from './harness'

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
          'Repository must be an HTTPS URL of at most 500 characters, without login credentials.',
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

    await t.test('a closed window refuses the save', async () => {
      submissions.closed = true
      const response = await save({ team_name: 'Too Late', version: 2 })
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'closed')
      submissions.closed = false
    })
  } finally {
    await app.close()
  }
})
