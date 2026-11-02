import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { teamSize } from '../../shared/portal/field-rules'
import {
  ParticipantsRefusal,
  type RosterGroup,
  type RosterMember,
} from '../src/review/participants'
import { refusalFrom } from '../src/review/participants-store'
import {
  buildApp,
  MemoryParticipantsStore,
  OTHER_USER_ID,
  sessionToken,
} from './harness'

function member(name: string, isLeader = false): RosterMember {
  return {
    userId: `id-${name}`,
    email: `${name.toLowerCase().replaceAll(' ', '.')}@example.com`,
    icName: name,
    university: 'APU',
    course: 'Computer Science',
    studyYear: 2,
    whatsapp: '+60123456789',
    resumePath: null,
    consentedAt: '2026-10-01T09:00:00.000Z',
    isLeader,
  }
}

function group(
  teamId: string | null,
  teamName: string,
  members: RosterMember[],
  entryStatus: 'draft' | 'submitted' | null = null,
): RosterGroup {
  return {
    teamId,
    teamName,
    trackId: teamId === null ? '' : 'campus',
    entryStatus,
    memberCount: members.length,
    members,
  }
}

async function appWith(
  participants: MemoryParticipantsStore,
): Promise<INestApplication> {
  return buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    participants,
  )
}

test('organisers administer participants and teams', async (t) => {
  const participants = new MemoryParticipantsStore()
  participants.groups = [
    group(
      'team-1',
      'Alpha Builders',
      [member('Leader A', true), member('Member A1')],
      'draft',
    ),
    group(
      'team-2',
      'Beta Works',
      [member('Leader B', true), member('Member B1')],
      'submitted',
    ),
    group(
      null,
      'No team yet',
      Array.from({ length: 30 }, (_, index) => member(`Lone ${index + 1}`)),
    ),
  ]
  const app = await appWith(participants)
  const server = app.getHttpServer()
  const organiser = { Authorization: `Bearer ${sessionToken()}` }
  const judge = { Authorization: `Bearer ${sessionToken(OTHER_USER_ID)}` }
  const participantsPath = '/v1/review/participants'

  try {
    await t.test('the roster pages by team and caps the teamless', async () => {
      const response = await request(server)
        .get(participantsPath)
        .set(organiser)
      assert.equal(response.status, 200)
      assert.deepEqual(
        response.body.groups.map((row: RosterGroup) => row.teamName),
        ['Alpha Builders', 'Beta Works', 'No team yet'],
      )
      assert.equal(response.body.totalTeams, 2)
      assert.equal(response.body.totalGroups, 3)
      assert.equal(response.body.totalMembers, 34)
      assert.equal(response.body.withoutTeamTotal, 30)
      assert.equal(
        response.body.groups[0].members[0].email,
        'leader.a@example.com',
      )
      const teamless = response.body.groups.at(-1)
      assert.equal(teamless.memberCount, 30)
      assert.equal(teamless.members.length, 25)
    })

    await t.test(
      'the teamless group pages past its first members',
      async () => {
        const head = await request(server)
          .get(`${participantsPath}?memberLimit=25&memberOffset=0`)
          .set(organiser)
        const tail = await request(server)
          .get(`${participantsPath}?memberLimit=25&memberOffset=25`)
          .set(organiser)
        const teamlessHead = head.body.groups.at(-1)
        const teamlessTail = tail.body.groups.at(-1)
        assert.equal(teamlessHead.members.length, 25)
        assert.equal(teamlessTail.members.length, 5)
        assert.equal(
          teamlessTail.memberCount,
          30,
          'a page of the group still reports the whole group',
        )
        assert.equal(
          teamlessTail.members[0].icName,
          'Lone 26',
          'the second page starts where the first ended',
        )
      },
    )

    await t.test(
      'a teamless offset is clamped and defaults to none',
      async () => {
        participants.calls = []
        await request(server).get(participantsPath).set(organiser)
        await request(server)
          .get(`${participantsPath}?memberOffset=-5`)
          .set(organiser)
        await request(server)
          .get(`${participantsPath}?memberOffset=99999999999999999999`)
          .set(organiser)
        const [plain, negative, huge] = participants.calls.map(
          (call) => call.args[0] as { memberOffset: number },
        )
        assert.equal(plain!.memberOffset, 0)
        assert.equal(negative!.memberOffset, 0)
        assert.equal(huge!.memberOffset, Number.MAX_SAFE_INTEGER)
      },
    )

    await t.test(
      'a page never splits a team and the query is clamped',
      async () => {
        participants.calls = []
        await request(server)
          .get(`${participantsPath}?limit=99&page=0`)
          .set(organiser)
        await request(server)
          .get(`${participantsPath}?limit=0&page=0`)
          .set(organiser)
        await request(server).get(`${participantsPath}?page=3`).set(organiser)
        const [clampedHigh, clampedLow, paged] = participants.calls.map(
          (call) => call.args[0] as { limit: number; offset: number },
        )
        assert.equal(clampedHigh!.limit, 25)
        assert.equal(clampedLow!.limit, 1)
        assert.equal(paged!.limit, 10)
        assert.equal(paged!.offset, 30)

        const page = await request(server)
          .get(`${participantsPath}?limit=1&page=1`)
          .set(organiser)
        assert.equal(page.body.groups.length, 1)
        assert.equal(page.body.groups[0].teamName, 'Beta Works')
        assert.equal(page.body.groups[0].members.length, 2)
      },
    )

    await t.test('a search term reaches the read as text', async () => {
      participants.calls = []
      await request(server)
        .get(`${participantsPath}?query=${encodeURIComponent('%')}`)
        .set(organiser)
      assert.deepEqual(
        (participants.calls[0]?.args[0] as { query: string }).query,
        '%',
      )
    })

    await t.test(
      'a judge is refused the roster, not shown an empty one',
      async () => {
        const response = await request(server).get(participantsPath).set(judge)
        assert.equal(response.status, 403)
        assert.equal(response.body.code, 'not_organizer')
      },
    )

    await t.test('an unreachable database answers 503', async () => {
      participants.refuse(
        'roster',
        new ParticipantsRefusal(
          'unavailable',
          'unavailable',
          'The database did not answer.',
        ),
      )
      const response = await request(server)
        .get(participantsPath)
        .set(organiser)
      assert.equal(response.status, 503)
      assert.equal(response.body.code, 'unavailable')
      participants.refusals.clear()
    })

    await t.test('no rows is an answer, not an error', async () => {
      participants.groups = []
      const response = await request(server)
        .get(participantsPath)
        .set(organiser)
      assert.equal(response.status, 200)
      assert.deepEqual(response.body.groups, [])
      assert.equal(response.body.totalGroups, 0)
    })

    await t.test(
      'a participant correction is saved and answered 204',
      async () => {
        participants.calls = []
        const response = await request(server)
          .patch(`${participantsPath}/id-Leader%20A`)
          .set(organiser)
          .send({
            icName: 'Leader A Corrected',
            university: 'APU',
            course: 'Software Engineering',
            studyYear: 3,
            whatsapp: '+60199999999',
          })
        assert.equal(response.status, 204)
        assert.deepEqual(participants.calls[0]?.args, [
          'id-Leader A',
          {
            icName: 'Leader A Corrected',
            university: 'APU',
            course: 'Software Engineering',
            studyYear: 3,
            whatsapp: '+60199999999',
          },
        ])
      },
    )

    await t.test(
      'a value the rules refuse answers 422 with its fields',
      async () => {
        const base = {
          icName: 'Leader A',
          university: 'APU',
          course: 'Computer Science',
          studyYear: 2,
          whatsapp: '+60123456789',
        }
        for (const [field, body] of [
          ['whatsapp', { whatsapp: '0123456789' }],
          ['studyYear', { studyYear: 9 }],
          ['icName', { icName: 'A' }],
          ['course', { course: '' }],
        ] as const) {
          const response = await request(server)
            .patch(`${participantsPath}/id-Leader%20A`)
            .set(organiser)
            .send({ ...base, ...body })
          assert.equal(response.status, 422, `saving ${field}`)
          assert.equal(response.body.code, 'invalid_participant')
          assert.ok(response.body.message, 'a 422 carries a message')
          assert.ok(
            response.body.problems.some(
              (problem: { field: string }) => problem.field === field,
            ),
            `the 422 names ${field}`,
          )
        }
      },
    )

    await t.test(
      'removing a registration answers 204 or its refusal',
      async () => {
        const saved = await request(server)
          .delete(`${participantsPath}/id-Leader%20A`)
          .set(organiser)
        assert.equal(saved.status, 204)

        participants.refuse(
          'deleteProfile',
          new ParticipantsRefusal(
            'refused',
            'submitted_entry',
            'That participant leads a submitted entry, so their registration stays.',
          ),
        )
        const refused = await request(server)
          .delete(`${participantsPath}/id-Leader%20B`)
          .set(organiser)
        assert.equal(refused.status, 409)
        assert.equal(refused.body.code, 'submitted_entry')

        participants.refusals.clear()
        participants.refuse(
          'deleteProfile',
          new ParticipantsRefusal(
            'not_found',
            'participant_not_found',
            'No registration matches that participant.',
          ),
        )
        const missing = await request(server)
          .delete(`${participantsPath}/id-ghost`)
          .set(organiser)
        assert.equal(missing.status, 404)
        assert.equal(missing.body.code, 'participant_not_found')
        participants.refusals.clear()
      },
    )

    await t.test(
      'creating a team trims its name and needs a leader',
      async () => {
        participants.calls = []
        const created = await request(server)
          .post('/v1/review/teams')
          .set(organiser)
          .send({
            name: '  Delta Crew  ',
            trackId: 'open',
            leaderId: 'id-Lone 1',
          })
        assert.equal(created.status, 204)
        assert.deepEqual(participants.calls[0]?.args, [
          { name: 'Delta Crew', trackId: 'open', leaderId: 'id-Lone 1' },
        ])

        const noLeader = await request(server)
          .post('/v1/review/teams')
          .set(organiser)
          .send({ name: 'Delta Crew', trackId: 'open' })
        assert.equal(noLeader.status, 422)
        assert.equal(noLeader.body.code, 'invalid_team')
        assert.equal(noLeader.body.problems[0].field, 'leaderId')

        const badTrack = await request(server)
          .post('/v1/review/teams')
          .set(organiser)
          .send({ name: 'Delta Crew', trackId: 'nope', leaderId: 'id-Lone 1' })
        assert.equal(badTrack.status, 422)
        assert.equal(badTrack.body.problems[0].field, 'trackId')

        const shortName = await request(server)
          .post('/v1/review/teams')
          .set(organiser)
          .send({ name: 'D', trackId: 'open', leaderId: 'id-Lone 1' })
        assert.equal(shortName.status, 422)
        assert.equal(shortName.body.problems[0].field, 'name')

        participants.refuse(
          'createTeam',
          new ParticipantsRefusal(
            'refused',
            'already_on_team',
            'That participant is already on a team.',
          ),
        )
        const taken = await request(server)
          .post('/v1/review/teams')
          .set(organiser)
          .send({
            name: 'Delta Crew',
            trackId: 'open',
            leaderId: 'id-Leader A',
          })
        assert.equal(taken.status, 409)
        assert.equal(taken.body.code, 'already_on_team')
        participants.refusals.clear()
      },
    )

    await t.test('renaming a team answers 204 or 404', async () => {
      const renamed = await request(server)
        .patch('/v1/review/teams/team-1')
        .set(organiser)
        .send({ name: 'Alpha Builders Renamed', trackId: 'human' })
      assert.equal(renamed.status, 204)

      participants.refuse(
        'updateTeam',
        new ParticipantsRefusal(
          'not_found',
          'team_not_found',
          'No team matches that entry.',
        ),
      )
      const missing = await request(server)
        .patch('/v1/review/teams/team-ghost')
        .set(organiser)
        .send({ name: 'Ghost Team', trackId: 'human' })
      assert.equal(missing.status, 404)
      assert.equal(missing.body.code, 'team_not_found')
      participants.refusals.clear()
    })

    await t.test('deleting a team maps its refusals', async () => {
      const deleted = await request(server)
        .delete('/v1/review/teams/team-1')
        .set(organiser)
      assert.equal(deleted.status, 204)

      participants.refuse(
        'deleteTeam',
        new ParticipantsRefusal(
          'refused',
          'submitted_entry',
          'That team has submitted, so it cannot be deleted.',
        ),
      )
      const refused = await request(server)
        .delete('/v1/review/teams/team-2')
        .set(organiser)
      assert.equal(refused.status, 409)
      assert.equal(refused.body.code, 'submitted_entry')
      participants.refusals.clear()
    })

    await t.test('handing over a team maps its refusals', async () => {
      const handed = await request(server)
        .put('/v1/review/teams/team-1/leader')
        .set(organiser)
        .send({ userId: 'id-Member A1' })
      assert.equal(handed.status, 204)

      for (const [code, message] of [
        [
          'entry_exists',
          'This team already has an entry. Discard it before handing the team over.',
        ],
        ['not_a_member', 'Choose a member of this team.'],
      ] as const) {
        participants.refuse(
          'setTeamLeader',
          new ParticipantsRefusal('refused', code, message),
        )
        const response = await request(server)
          .put('/v1/review/teams/team-1/leader')
          .set(organiser)
          .send({ userId: 'id-outsider' })
        assert.equal(response.status, 409)
        assert.equal(response.body.code, code)
      }
      participants.refusals.clear()

      const empty = await request(server)
        .put('/v1/review/teams/team-1/leader')
        .set(organiser)
        .send({})
      assert.equal(empty.status, 422)
      assert.equal(empty.body.problems[0].field, 'userId')
    })

    await t.test('discarding a draft entry maps its refusals', async () => {
      const discarded = await request(server)
        .delete('/v1/review/teams/team-1/entry')
        .set(organiser)
      assert.equal(discarded.status, 204)

      participants.refuse(
        'discardEntry',
        new ParticipantsRefusal(
          'refused',
          'submitted_entry',
          'That entry is submitted, so it cannot be discarded.',
        ),
      )
      const refused = await request(server)
        .delete('/v1/review/teams/team-2/entry')
        .set(organiser)
      assert.equal(refused.status, 409)
      assert.equal(refused.body.code, 'submitted_entry')
      participants.refusals.clear()
    })

    await t.test('adding a member passes the shared size limit', async () => {
      participants.calls = []
      const added = await request(server)
        .put('/v1/review/teams/team-1/members/id-Lone%201')
        .set(organiser)
      assert.equal(added.status, 204)
      assert.deepEqual(participants.calls[0]?.args, [
        'team-1',
        'id-Lone 1',
        teamSize.max,
      ])

      for (const [code, message] of [
        ['team_full', 'That team already has the maximum of 5 participants.'],
        [
          'leader_locked',
          'Hand the team to another member before moving its leader.',
        ],
        ['already_on_team', 'That participant is already on this team.'],
      ] as const) {
        participants.refuse(
          'setMemberTeam',
          new ParticipantsRefusal('refused', code, message),
        )
        const response = await request(server)
          .put('/v1/review/teams/team-1/members/id-Leader%20A')
          .set(organiser)
        assert.equal(response.status, 409)
        assert.equal(response.body.code, code)
      }
      participants.refusals.clear()
    })

    await t.test('removing a member answers 204 or leader_locked', async () => {
      const removed = await request(server)
        .delete('/v1/review/teams/team-1/members/id-Member%20A1')
        .set(organiser)
      assert.equal(removed.status, 204)

      participants.refuse(
        'removeMember',
        new ParticipantsRefusal(
          'refused',
          'leader_locked',
          'Hand the team to another member before removing its leader.',
        ),
      )
      const refused = await request(server)
        .delete('/v1/review/teams/team-1/members/id-Leader%20A')
        .set(organiser)
      assert.equal(refused.status, 409)
      assert.equal(refused.body.code, 'leader_locked')
      participants.refusals.clear()
    })

    await t.test(
      'every write refuses a judge before touching anything',
      async () => {
        const writes: (() => request.Test)[] = [
          () => request(server).delete(`${participantsPath}/id-Leader%20A`),
          () =>
            request(server)
              .post('/v1/review/teams')
              .send({ name: 'Gamma', trackId: 'open', leaderId: 'id-Lone 1' }),
          () =>
            request(server)
              .patch('/v1/review/teams/team-1')
              .send({ name: 'Alpha', trackId: 'open' }),
          () => request(server).delete('/v1/review/teams/team-1'),
          () =>
            request(server)
              .put('/v1/review/teams/team-1/leader')
              .send({ userId: 'id-Member A1' }),
          () => request(server).delete('/v1/review/teams/team-1/entry'),
          () =>
            request(server).put('/v1/review/teams/team-1/members/id-Lone%201'),
          () =>
            request(server).delete(
              '/v1/review/teams/team-1/members/id-Lone%201',
            ),
        ]
        for (const write of writes) {
          const response = await write().set(judge)
          assert.equal(response.status, 403)
          assert.equal(response.body.code, 'not_organizer')
        }
      },
    )
  } finally {
    await app.close()
  }
})

test('a correction naming an unlisted institution reads as a refusal', () => {
  const refusal = refusalFrom({
    message:
      'insert or update on table "portal_profiles" violates foreign key constraint "portal_profiles_institution_fk"',
    code: '23503',
  })
  assert.equal(refusal.kind, 'refused')
  assert.equal(refusal.code, 'unknown_institution')
  assert.match(refusal.message, /institution/)
})

test('an unrecognised store failure still reads as an outage', () => {
  assert.equal(refusalFrom({ message: 'boom' }).kind, 'unavailable')
})
