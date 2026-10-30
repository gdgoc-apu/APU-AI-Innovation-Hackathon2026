import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { USER_ID, buildApp, memoryStore, sessionToken } from './harness'
import { audienceRule } from '../../shared/portal/notice'

const valid = {
  icName: 'Nur Aisyah Rahman',
  university: 'Asia Pacific University of Technology & Innovation (APU)',
  course: 'Computer Science',
  studyYear: 2,
  whatsapp: '+60123456789',
  consented: true,
  resumePath: `${USER_ID}/11111111-1111-4111-8111-111111111111.pdf`,
}

test('a participant captures exactly one profile of their own', async (t) => {
  const store = memoryStore()
  const app = await buildApp(store)
  const server = app.getHttpServer()
  const auth = sessionToken()

  try {
    await t.test('a participant starts with no profile', async () => {
      const response = await request(server)
        .get('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
      assert.equal(response.status, 200)
      assert.equal(response.body.profile, null)
    })

    await t.test(
      'saving returns the stored profile with consent time',
      async () => {
        const response = await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send(valid)
        assert.equal(response.status, 200)
        assert.equal(response.body.profile.icName, valid.icName)
        assert.equal(response.body.profile.studyYear, 2)
        assert.equal(response.body.profile.userId, USER_ID)
        assert.ok(response.body.profile.consentedAt)
      },
    )

    await t.test(
      'the details step is finished, so the session onboarded',
      async () => {
        const response = await request(server)
          .get('/v1/session')
          .set('Authorization', `Bearer ${auth}`)
        assert.equal(response.body.onboarded, true)
      },
    )

    await t.test('a second save updates the same row', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .send({ ...valid, course: 'Data Science', studyYear: '3' })
      assert.equal(response.status, 200)
      assert.equal(response.body.profile.course, 'Data Science')
      assert.equal(response.body.profile.studyYear, 3)
      assert.equal(store.profiles.size, 1)
    })

    await t.test(
      'the body cannot choose whose profile is written',
      async () => {
        await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send({ ...valid, userId: '22222222-2222-4222-8222-222222222222' })
        assert.deepEqual([...store.profiles.keys()], [USER_ID])
      },
    )

    await t.test(
      'an invalid value is refused with the shared rule text',
      async () => {
        const response = await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send({ ...valid, whatsapp: '0123456789' })
        assert.equal(response.status, 422)
        assert.equal(response.body.code, 'invalid_profile')
        assert.equal(
          response.body.message,
          'WhatsApp number must be in international format, for example +60123456789.',
        )
      },
    )

    await t.test('consent has to be given explicitly', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .send({ ...valid, consented: false })
      assert.equal(response.status, 422)
      assert.equal(
        response.body.message,
        'Confirm that you agree to the data privacy notice.',
      )
    })

    await t.test('a profile cannot be saved without a resume', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .send({ ...valid, resumePath: null })
      assert.equal(response.status, 422)
      assert.equal(
        response.body.message,
        'Attach your resume as a PDF before you save.',
      )
    })

    await t.test('a body without the expected fields is refused', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .send({ notAProfile: true, consented: 'yes' })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_profile')
    })

    await t.test('a body that is not a JSON object is refused', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .set('Content-Type', 'application/json')
        .send('"not a profile"')
      assert.equal(response.status, 400)
    })

    await t.test(
      'a resume path is recorded and survives later edits',
      async () => {
        const path = `${USER_ID}/11111111-1111-4111-8111-111111111111.pdf`
        const saved = await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send({ ...valid, resumePath: path })
        assert.equal(saved.status, 200)
        assert.equal(saved.body.profile.resumePath, path)

        const edited = await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send({ ...valid, course: 'Software Engineering' })
        assert.equal(edited.body.profile.resumePath, path)
      },
    )

    await t.test('a university outside the catalogue is refused', async () => {
      const response = await request(server)
        .put('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
        .send({ ...valid, university: 'Nowhere University' })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_profile')
      assert.equal(
        response.body.message,
        'Choose your university from the list of institutions.',
      )
      const stored = await request(server)
        .get('/v1/profile')
        .set('Authorization', `Bearer ${auth}`)
      assert.equal(stored.body.profile.university, valid.university)
    })

    await t.test(
      'a listed university that is not the host one is refused',
      async () => {
        const response = await request(server)
          .put('/v1/profile')
          .set('Authorization', `Bearer ${auth}`)
          .send({ ...valid, university: 'AIMST University' })
        assert.equal(response.status, 422)
        assert.equal(response.body.code, 'invalid_profile')
        assert.equal(response.body.message, audienceRule)
      },
    )

    await t.test(
      'a team member keeps their institution but edits the rest',
      async () => {
        const memberStore = memoryStore()
        memberStore.teams.add(USER_ID)
        const memberApp = await buildApp(memberStore)
        const memberServer = memberApp.getHttpServer()
        try {
          const created = await request(memberServer)
            .put('/v1/profile')
            .set('Authorization', `Bearer ${auth}`)
            .send(valid)
          assert.equal(created.status, 200)

          const moved = await request(memberServer)
            .put('/v1/profile')
            .set('Authorization', `Bearer ${auth}`)
            .send({ ...valid, university: 'AIMST University' })
          assert.equal(moved.status, 422)
          assert.equal(
            moved.body.message,
            'Leave your team before changing your institution.',
          )

          const edited = await request(memberServer)
            .put('/v1/profile')
            .set('Authorization', `Bearer ${auth}`)
            .send({ ...valid, course: 'Software Engineering' })
          assert.equal(edited.status, 200)
          assert.equal(edited.body.profile.course, 'Software Engineering')
          assert.equal(edited.body.profile.university, valid.university)
        } finally {
          await memberApp.close()
        }
      },
    )

    await t.test('writing a profile needs a session', async () => {
      const response = await request(server).put('/v1/profile').send(valid)
      assert.equal(response.status, 401)
    })
  } finally {
    await app.close()
  }
})
