import {
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  profileFieldProblems,
  teamProblems,
  teamSize,
  type FieldProblem,
  type SubmissionStatus,
} from '../../../shared/portal/field-rules'
import { asObject } from '../http/body'
import { guardStore, unavailable } from '../http/store-guard'
import {
  ParticipantsRefusal,
  type NewTeam,
  type ParticipantFields,
  type ParticipantsFailureKind,
  type TeamFields,
} from './participants'
import { shortlistRules, type PortalSettingsInput } from './review'
import {
  PARTICIPANTS_STORE,
  type ParticipantsStore,
} from './participants-store'
import {
  REVIEW_STORE,
  ReviewStoreError,
  type ReviewStore,
} from './review-store'

const DEFAULT_LIMIT = 25
const MAX_LIMIT = 100
const PARTICIPANTS_PAGE_SIZE = 10
const MAX_PARTICIPANTS_PAGE_SIZE = 25
const MAX_SEARCH_LENGTH = 80
/** How many teamless people one roster read returns; the caller pages the group with memberOffset. */
const UNASSIGNED_MEMBER_LIMIT = 25
/** Ceiling on the teamless people one read returns, so a whole-group read stays one bounded answer. */
const MAX_PARTICIPANTS_MEMBER_LIMIT = 500
/** No team holds more than a handful, so a size bound above this only has to stay meaningful. */
const MAX_TEAM_SIZE_FILTER = 1000
const MAX_TRACK_LENGTH = 40
const ON_TEAM_CHOICES = ['yes', 'no'] as const
const ENTRY_STATUS_CHOICES = ['none', 'draft', 'submitted'] as const

@Injectable()
export class ReviewService {
  constructor(
    @Inject(REVIEW_STORE) private readonly store: ReviewStore,
    @Inject(PARTICIPANTS_STORE)
    private readonly participants: ParticipantsStore,
  ) {}

  async entries(token: string, userId: string, query: Record<string, unknown>) {
    const status = readStatus(query.status)
    const limit = readNumber(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT)
    const offset = readNumber(query.offset, 0, 0, Number.MAX_SAFE_INTEGER)
    return this.guard(() =>
      this.store.entries(token, userId, { status, limit, offset }),
    )
  }

  async registrations(token: string, userId: string) {
    return this.guard(() => this.store.registrations(token, userId))
  }

  async settings(token: string, userId: string) {
    return this.guard(() => this.store.settings(token, userId))
  }

  async setSettings(token: string, userId: string, body: unknown) {
    const settings = readSettings(body)
    return this.guard(() => this.store.setSettings(token, userId, settings))
  }

  async shortlist(token: string, userId: string, submissionId: string) {
    const state = await this.guard(() =>
      this.store.shortlist(token, userId, readSubmissionId(submissionId)),
    )
    if (state === null) throw entryNotFound()
    return state
  }

  async removeShortlist(token: string, userId: string, submissionId: string) {
    const removed = await this.guard(() =>
      this.store.removeShortlist(token, userId, readSubmissionId(submissionId)),
    )
    if (!removed) throw entryNotFound()
  }

  async roster(token: string, userId: string, query: Record<string, unknown>) {
    const search =
      typeof query.query === 'string'
        ? query.query.trim().slice(0, MAX_SEARCH_LENGTH)
        : ''
    const limit = readNumber(
      query.limit,
      PARTICIPANTS_PAGE_SIZE,
      1,
      MAX_PARTICIPANTS_PAGE_SIZE,
    )
    const page = readNumber(query.page, 0, 0, Number.MAX_SAFE_INTEGER)
    return this.guardParticipants(() =>
      this.participants.roster(token, userId, {
        query: search,
        limit,
        offset: page * limit,
        memberLimit: readNumber(
          query.memberLimit,
          UNASSIGNED_MEMBER_LIMIT,
          1,
          MAX_PARTICIPANTS_MEMBER_LIMIT,
        ),
        memberOffset: readNumber(
          query.memberOffset,
          0,
          0,
          Number.MAX_SAFE_INTEGER,
        ),
        filters: {
          onTeam: readChoice(query.onTeam, ON_TEAM_CHOICES, 'any'),
          minSize: readOptionalNumber(query.minSize, 1, MAX_TEAM_SIZE_FILTER),
          maxSize: readOptionalNumber(query.maxSize, 1, MAX_TEAM_SIZE_FILTER),
          leadersOnly: query.leadersOnly === 'true',
          entryStatus: readChoice(
            query.entryStatus,
            ENTRY_STATUS_CHOICES,
            'any',
          ),
          trackId:
            typeof query.trackId === 'string'
              ? query.trackId.trim().slice(0, MAX_TRACK_LENGTH)
              : null,
        },
      }),
    )
  }

  async updateParticipant(
    token: string,
    userId: string,
    participantId: string,
    body: unknown,
  ) {
    return this.guardParticipants(async () => {
      await this.participants.updateProfile(
        token,
        userId,
        participantId,
        readParticipant(body),
      )
    })
  }

  async deleteParticipant(
    token: string,
    userId: string,
    participantId: string,
  ) {
    return this.guardParticipants(() =>
      this.participants.deleteProfile(token, userId, participantId),
    )
  }

  async createTeam(token: string, userId: string, body: unknown) {
    return this.guardParticipants(async () => {
      await this.participants.createTeam(token, userId, readNewTeam(body))
    })
  }

  async updateTeam(
    token: string,
    userId: string,
    teamId: string,
    body: unknown,
  ) {
    return this.guardParticipants(async () => {
      await this.participants.updateTeam(token, userId, teamId, readTeam(body))
    })
  }

  async deleteTeam(token: string, userId: string, teamId: string) {
    return this.guardParticipants(() =>
      this.participants.deleteTeam(token, userId, teamId),
    )
  }

  async setTeamLeader(
    token: string,
    userId: string,
    teamId: string,
    body: unknown,
  ) {
    return this.guardParticipants(async () => {
      await this.participants.setTeamLeader(
        token,
        userId,
        teamId,
        readParticipantId(body),
      )
    })
  }

  async discardEntry(token: string, userId: string, teamId: string) {
    return this.guardParticipants(() =>
      this.participants.discardEntry(token, userId, teamId),
    )
  }

  async addTeamMember(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ) {
    return this.guardParticipants(() =>
      this.participants.setMemberTeam(
        token,
        userId,
        teamId,
        participantId,
        teamSize.max,
      ),
    )
  }

  async removeTeamMember(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ) {
    return this.guardParticipants(() =>
      this.participants.removeMember(token, userId, teamId, participantId),
    )
  }

  private readonly guard = guardStore(
    (error): error is ReviewStoreError => error instanceof ReviewStoreError,
    (error) =>
      error.kind === 'not_organizer'
        ? new ForbiddenException({
            code: 'not_organizer',
            message: error.message,
          })
        : unavailable(error.message),
  )

  private readonly guardParticipants = guardStore(
    (error): error is ParticipantsRefusal =>
      error instanceof ParticipantsRefusal,
    toHttp,
  )
}

function readStatus(value: unknown): SubmissionStatus | null {
  return value === 'draft' || value === 'submitted' ? value : null
}

function readNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isInteger(parsed)) return fallback
  return Math.min(Math.max(parsed, min), max)
}

/** A bound the caller may leave out, where leaving it out means the bound does not apply. */
function readOptionalNumber(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null) return null
  if (String(value).trim() === '') return null
  const parsed = Number.parseInt(String(value), 10)
  if (!Number.isInteger(parsed)) return null
  return Math.min(Math.max(parsed, min), max)
}

/** One value from a fixed vocabulary, or the fallback when the caller sends anything else. */
function readChoice<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function readDeadline(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') return undefined
  const stamp = new Date(value)
  if (Number.isNaN(stamp.getTime())) return undefined
  return stamp.toISOString()
}

/** A threshold the settings column accepts: 1 to 10 in steps of a hundredth. */
function readThreshold(value: unknown): number | null {
  const { min, max, decimals } = shortlistRules.threshold
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < min || value > max) return null
  if (Number(value.toFixed(decimals)) !== value) return null
  return value
}

/** The id shape the submissions table accepts; anything else cannot name a submitted entry. */
const SUBMISSION_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function entryNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'entry_not_found',
    message: 'That entry is not a submitted entry.',
  })
}

function readSubmissionId(value: string): string {
  if (!SUBMISSION_ID.test(value)) throw entryNotFound()
  return value
}

/** Refuses one bad field of the settings form, in the shape that form already displays. */
function invalidSettings(problem: FieldProblem): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'invalid_settings',
    message: problem.message,
    problems: [problem],
  })
}

function readSettings(body: unknown): PortalSettingsInput {
  const value = asObject(body)
  if (typeof value.submissionsOpen !== 'boolean')
    throw invalidSettings({
      field: 'submissionsOpen',
      message: 'Say whether submissions are open.',
    })
  const deadline = readDeadline(value.deadline)
  if (deadline === undefined)
    throw invalidSettings({
      field: 'deadline',
      message: 'The deadline must be a date and time, or empty.',
    })
  const rule = asObject(value.autoShortlist)
  const threshold = readThreshold(rule.threshold)
  if (threshold === null)
    throw invalidSettings({
      field: 'autoShortlist.threshold',
      message: `The shortlist threshold must be a number from ${shortlistRules.threshold.min} to ${shortlistRules.threshold.max}, in steps of ${(1 / 10 ** shortlistRules.threshold.decimals).toFixed(shortlistRules.threshold.decimals)}.`,
    })
  if (typeof rule.enabled !== 'boolean')
    throw invalidSettings({
      field: 'autoShortlist.enabled',
      message: 'Say whether a high score shortlists an entry automatically.',
    })
  return {
    submissionsOpen: value.submissionsOpen,
    deadline,
    autoShortlist: { enabled: rule.enabled, threshold },
  }
}

const REFUSAL_STATUS: Record<ParticipantsFailureKind, number> = {
  not_organizer: 403,
  unavailable: 503,
  invalid: 422,
  refused: 409,
  not_found: 404,
}

/** One mapping for every organiser refusal, so a new code cannot pick its own status. */
function toHttp(refusal: ParticipantsRefusal): HttpException {
  const body: Record<string, unknown> = {
    code: refusal.code,
    message: refusal.message,
  }
  if (refusal.problems.length > 0) body.problems = refusal.problems
  return new HttpException(body, REFUSAL_STATUS[refusal.kind])
}

function invalid(
  code: string,
  problems: readonly FieldProblem[],
): ParticipantsRefusal {
  return new ParticipantsRefusal(
    'invalid',
    code,
    problems[0]?.message ?? 'Check the details you entered.',
    problems,
  )
}

function readText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function readParticipant(body: unknown): ParticipantFields {
  const value = asObject(body)
  const fields = {
    icName: readText(value.icName),
    university: readText(value.university),
    course: readText(value.course),
    studyYear: readText(value.studyYear),
    whatsapp: readText(value.whatsapp),
  }
  const problems = profileFieldProblems(fields)
  if (problems.length > 0) throw invalid('invalid_participant', problems)
  return { ...fields, studyYear: Number(fields.studyYear.trim()) }
}

function readTeam(body: unknown): TeamFields {
  const value = asObject(body)
  const fields = {
    name: readText(value.name),
    trackId: readText(value.trackId),
  }
  const problems = teamProblems(fields)
  if (problems.length > 0) throw invalid('invalid_team', problems)
  return { name: fields.name.trim(), trackId: fields.trackId }
}

function readNewTeam(body: unknown): NewTeam {
  const team = readTeam(body)
  const leaderId = readText(asObject(body).leaderId)
  if (leaderId === '')
    throw invalid('invalid_team', [
      {
        field: 'leaderId',
        message: 'Choose the participant who leads this team.',
      },
    ])
  return { ...team, leaderId }
}

function readParticipantId(body: unknown): string {
  const participantId = readText(asObject(body).userId)
  if (participantId === '')
    throw invalid('invalid_participant', [
      { field: 'userId', message: 'Choose a participant.' },
    ])
  return participantId
}
