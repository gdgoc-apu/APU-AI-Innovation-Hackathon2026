import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {
  buildApp,
  OTHER_USER_ID,
  sessionToken,
  testConfig,
  uploadDoubles,
  USER_ID,
} from './harness'
import { s3ClientOptions } from '../src/uploads/s3-storage'

test('uploads are one-shot signed targets that belong to one caller', async (t) => {
  const doubles = uploadDoubles()
  const app = await buildApp(undefined, doubles)
  const server = app.getHttpServer()
  const auth = (token = sessionToken()) => ({
    Authorization: `Bearer ${token}`,
  })
  const post = (path: string, body: unknown, token?: string) =>
    request(server)
      .post(path)
      .set(auth(token))
      .send(body as object)

  try {
    await t.test('a caller must be signed in', async () => {
      const response = await request(server)
        .post('/v1/uploads/sign')
        .send({ kind: 'deck', fileName: 'deck.pdf', size: 1024 })
      assert.equal(response.status, 401)
    })

    await t.test('an unknown file kind is refused by name', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'trophy',
        fileName: 'a.pdf',
        size: 1,
      })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_upload')
      assert.equal(response.body.message, 'Choose a pitch deck or a resume.')
    })

    await t.test('a file past the published limit is refused', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'deck.pdf',
        contentType: 'application/pdf',
        size: 10 * 1024 * 1024 + 1,
      })
      assert.equal(response.status, 422)
      assert.match(response.body.message, /10 MB/)
    })

    await t.test('a wrong file type names the accepted type', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'notes.txt',
        contentType: 'text/plain',
        size: 1024,
      })
      assert.equal(response.status, 422)
      assert.match(response.body.message, /application\/pdf/)
    })

    let key = ''
    await t.test('a valid deck is signed under the caller prefix', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'My Deck (final).PDF',
        contentType: 'application/pdf',
        size: 2 * 1024 * 1024,
      })
      assert.equal(response.status, 201)
      assert.ok(response.body.key.startsWith(`${USER_ID}/`))
      assert.ok(
        response.body.key.endsWith('-My-Deck-final.pdf'),
        'the original name rides along in the key so a later visit can name the file again',
      )
      assert.match(response.body.url, /storage\.test\/upload/)
      key = response.body.key
      assert.equal(doubles.storage.signed.length, 1)
    })

    await t.test(
      'a deck is written inside the deck prefix of the one bucket',
      async () => {
        assert.equal(doubles.storage.signed[0]?.bucket, 'test-bucket')
        assert.equal(doubles.storage.signed[0]?.key, `decks/${key}`)
      },
    )

    await t.test(
      'the caller only ever sees the key, never the storage prefix',
      async () => {
        assert.ok(
          !key.startsWith('decks/'),
          'the stored deck_path must stay relative so moving the prefix does not orphan rows',
        )
      },
    )

    await t.test(
      'a resume shares the bucket but not the deck prefix',
      async () => {
        const response = await post('/v1/uploads/sign', {
          kind: 'resume',
          fileName: 'cv.pdf',
          contentType: 'application/pdf',
          size: 2048,
        })
        assert.equal(response.status, 201)
        assert.equal(doubles.storage.signed[1]?.bucket, 'test-bucket')
        assert.ok(
          doubles.storage.signed[1]?.key.startsWith(`resumes/${USER_ID}/`),
        )
      },
    )

    await t.test(
      'a name that could climb out of the caller folder is flattened',
      async () => {
        const response = await post('/v1/uploads/sign', {
          kind: 'resume',
          fileName: '../../etc/pass wd.pdf',
          contentType: 'application/pdf',
          size: 2048,
        })
        assert.equal(response.status, 201)
        assert.ok(
          response.body.key.endsWith('-etc-pass-wd.pdf'),
          'a name can never climb out of the caller folder',
        )
        assert.equal(response.body.key.split('/').length, 2)
      },
    )

    await t.test('a caller downloads their own file', async () => {
      const response = await post('/v1/uploads/download', {
        kind: 'deck',
        key,
      })
      assert.equal(response.status, 201)
      assert.match(
        response.body.url,
        /storage\.test\/download\/test-bucket\/decks\//,
      )
      assert.equal(
        doubles.storage.downloads.at(-1)?.fileName,
        'My-Deck-final.pdf',
      )
      assert.equal(response.body.name, 'My-Deck-final.pdf')
    })

    await t.test(
      'a key stored before names were kept downloads under the default name',
      async () => {
        const legacy = `${USER_ID}/11111111-1111-4111-8111-111111111111.pdf`
        const response = await post('/v1/uploads/download', {
          kind: 'deck',
          key: legacy,
        })
        assert.equal(response.status, 201)
        assert.equal(
          doubles.storage.downloads.at(-1)?.fileName,
          'pitch-deck.pdf',
        )
        assert.equal(response.body.name, 'pitch-deck.pdf')
      },
    )

    await t.test('another participant cannot download it', async () => {
      const response = await post(
        '/v1/uploads/download',
        { kind: 'deck', key },
        sessionToken(OTHER_USER_ID),
      )
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'forbidden')
    })

    await t.test(
      'an organiser can be granted a file outside their prefix',
      async () => {
        doubles.access.organisers.add(OTHER_USER_ID)
        const response = await post(
          '/v1/uploads/download',
          { kind: 'deck', key },
          sessionToken(OTHER_USER_ID),
        )
        assert.equal(response.status, 201)
        assert.match(response.body.url, /storage\.test\/download/)
        doubles.access.organisers.delete(OTHER_USER_ID)
      },
    )

    await t.test(
      'a key that is not an accepted type is not found',
      async () => {
        const response = await post('/v1/uploads/download', {
          kind: 'deck',
          key: `${USER_ID}/notes.txt`,
        })
        assert.equal(response.status, 404)
      },
    )

    await t.test(
      'a caller removes their own file but not a stranger key',
      async () => {
        const own = await request(server)
          .post('/v1/uploads/remove')
          .set(auth())
          .send({ kind: 'deck', key })
        assert.equal(own.status, 204)
        assert.equal(doubles.storage.removed.length, 1)
        assert.deepEqual(doubles.storage.removed[0], {
          bucket: 'test-bucket',
          key: `decks/${key}`,
        })
        const stranger = await request(server)
          .post('/v1/uploads/remove')
          .set(auth())
          .send({ kind: 'deck', key: `${OTHER_USER_ID}/abc.pdf` })
        assert.equal(stranger.status, 403)
        assert.equal(doubles.storage.removed.length, 1)
      },
    )

    await t.test(
      'a judge reads a submitted deck but nothing else',
      async () => {
        // The judge is not the owner, so the owner-prefix shortcut cannot mask the judge rule.
        const deckKey = `${USER_ID}/judged.pdf`
        const resumeKey = `${USER_ID}/resume.pdf`
        const asJudge = {
          Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}`,
        }

        const draft = await request(server)
          .post('/v1/uploads/download')
          .set(asJudge)
          .send({ kind: 'deck', key: deckKey })
        assert.equal(draft.status, 403)

        doubles.access.submittedDecks.add(deckKey)
        const submitted = await request(server)
          .post('/v1/uploads/download')
          .set(asJudge)
          .send({ kind: 'deck', key: deckKey })
        assert.equal(submitted.status, 201)

        const resume = await request(server)
          .post('/v1/uploads/download')
          .set(asJudge)
          .send({ kind: 'resume', key: resumeKey })
        assert.equal(resume.status, 403)
        doubles.access.submittedDecks.delete(deckKey)
      },
    )

    await t.test(
      'a stored file reports the name and size it was saved with',
      async () => {
        doubles.storage.objects.add(`test-bucket/decks/${key}`)
        doubles.storage.sizes.set(`test-bucket/decks/${key}`, 2_048_000)
        const response = await post('/v1/uploads/info', {
          kind: 'deck',
          key,
        })
        assert.equal(response.status, 201)
        assert.deepEqual(response.body, {
          name: 'My-Deck-final.pdf',
          size: 2_048_000,
        })
      },
    )

    await t.test('another participant cannot read its details', async () => {
      const response = await post(
        '/v1/uploads/info',
        { kind: 'deck', key },
        sessionToken(OTHER_USER_ID),
      )
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'forbidden')
    })

    await t.test(
      'a key stored before names were kept still reports its size',
      async () => {
        const legacy = `${USER_ID}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf`
        doubles.storage.objects.add(`test-bucket/decks/${legacy}`)
        doubles.storage.sizes.set(`test-bucket/decks/${legacy}`, 1024)
        const response = await post('/v1/uploads/info', {
          kind: 'deck',
          key: legacy,
        })
        assert.equal(response.status, 201)
        assert.deepEqual(response.body, { name: null, size: 1024 })
      },
    )

    await t.test(
      'an object the bucket no longer holds is not found',
      async () => {
        doubles.storage.objects.delete(`test-bucket/decks/${key}`)
        const response = await post('/v1/uploads/info', { kind: 'deck', key })
        assert.equal(response.status, 404)
        assert.equal(response.body.code, 'not_found')
      },
    )

    await t.test(
      'a key that is not an accepted type has no details',
      async () => {
        const response = await post('/v1/uploads/info', {
          kind: 'deck',
          key: `${USER_ID}/notes.txt`,
        })
        assert.equal(response.status, 404)
      },
    )

    await t.test(
      'a failed access check is not reported as a refusal',
      async () => {
        doubles.access.failure = 'connection reset'
        try {
          const response = await post('/v1/uploads/download', {
            kind: 'deck',
            key: `${OTHER_USER_ID}/someone-else.pdf`,
          })
          assert.equal(response.status, 503)
          assert.equal(response.body.code, 'unavailable')
        } finally {
          doubles.access.failure = null
        }
      },
    )

    await t.test('a video is no longer an upload kind', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'video',
        fileName: 'demo.mp4',
        contentType: 'video/mp4',
        size: 1024,
      })
      assert.equal(response.status, 422)
      assert.equal(response.body.message, 'Choose a pitch deck or a resume.')
    })

    await t.test('a member is not signed a deck target', async () => {
      doubles.access.leader = false
      try {
        const before = doubles.storage.signed.length
        const response = await post('/v1/uploads/sign', {
          kind: 'deck',
          fileName: 'deck.pdf',
          contentType: 'application/pdf',
          size: 1024,
        })
        assert.equal(response.status, 403)
        assert.equal(response.body.code, 'not_leader')
        assert.equal(
          response.body.message,
          'Only the team leader can attach the pitch deck.',
        )
        assert.equal(
          doubles.storage.signed.length,
          before,
          'a refused caller must not leave an object that could never be recorded',
        )
      } finally {
        doubles.access.leader = true
      }
    })

    await t.test('a member still uploads their own resume', async () => {
      doubles.access.leader = false
      try {
        const response = await post('/v1/uploads/sign', {
          kind: 'resume',
          fileName: 'cv.pdf',
          contentType: 'application/pdf',
          size: 2048,
        })
        assert.equal(response.status, 201)
        assert.ok(response.body.key.startsWith(`${USER_ID}/`))
      } finally {
        doubles.access.leader = true
      }
    })
  } finally {
    await app.close()
  }
})

test('storage credentials follow the configured role', async (t) => {
  const roleArn = 'arn:aws:iam::817137372673:role/S3PresignRole'

  await t.test('an assumed role renews its own credentials', () => {
    const options = s3ClientOptions({
      ...testConfig,
      aws: { ...testConfig.aws, roleArn },
    })

    assert.equal(options.region, 'ap-southeast-1')
    assert.equal(
      typeof options.credentials,
      'function',
      'a role must be reached through a refreshing provider, not a fixed key pair',
    )
  })

  await t.test('fixed keys are used when no role is configured', () => {
    const options = s3ClientOptions(testConfig)

    assert.deepEqual(options.credentials, {
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
    })
  })

  await t.test('blank credentials defer to the runtime itself', () => {
    const options = s3ClientOptions({
      ...testConfig,
      aws: { ...testConfig.aws, accessKeyId: null, secretAccessKey: null },
    })

    assert.equal(
      options.credentials,
      undefined,
      'the SDK must fall back to an instance or task role rather than no credentials',
    )
  })
})
