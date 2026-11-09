import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import type { SubmissionFields } from '../../shared/portal/field-rules'
import type { ReviewEntry, RegistrationMember } from '../src/review/review'
import {
  buildApp,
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

function entry(teamName: string, status: 'draft' | 'submitted'): ReviewEntry {
  return {
    submission: submission({ status }),
    teamName,
    trackId: 'campus',
    memberCount: 2,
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
    entry('Quiet Builders', 'draft'),
    entry('Loud Ones', 'submitted'),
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
  const app = await buildApp(undefined, undefined, undefined, undefined, review)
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

    await t.test('the window round-trips on the server clock', async () => {
      const before = await request(server)
        .get('/v1/review/window')
        .set(organiser)
      assert.equal(before.status, 200)
      assert.equal(before.body.submissionsOpen, true)

      const saved = await request(server)
        .put('/v1/review/window')
        .set(organiser)
        .send({ submissionsOpen: false, deadline: '2026-11-08T15:59:00Z' })
      assert.equal(saved.status, 200)
      assert.equal(saved.body.submissionsOpen, false)
      assert.equal(saved.body.deadline, '2026-11-08T15:59:00.000Z')

      const cleared = await request(server)
        .put('/v1/review/window')
        .set(organiser)
        .send({ submissionsOpen: true, deadline: null })
      assert.equal(cleared.status, 200)
      assert.equal(cleared.body.deadline, null)
    })

    await t.test('a nonsense window is refused', async () => {
      const missing = await request(server)
        .put('/v1/review/window')
        .set(organiser)
        .send({ deadline: null })
      assert.equal(missing.status, 422)
      assert.equal(missing.body.code, 'invalid_window')

      const badDate = await request(server)
        .put('/v1/review/window')
        .set(organiser)
        .send({ submissionsOpen: true, deadline: 'next tuesday' })
      assert.equal(badDate.status, 422)
      assert.equal(
        badDate.body.message,
        'The deadline must be a date and time, or empty.',
      )
    })

    await t.test('a participant cannot change the window', async () => {
      const response = await request(server)
        .put('/v1/review/window')
        .set(participant)
        .send({ submissionsOpen: false, deadline: null })
      assert.equal(response.status, 403)
    })
  } finally {
    await app.close()
  }
})
