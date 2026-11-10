import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The judging workspace is a separate repository. When its source is next to this one, this test keeps
 * its copy of the API contract honest; when it is not, those comparisons are skipped and only the
 * checks that live entirely in this repository run.
 */

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')

const contractFile = join(root, '..', 'Judge-Portal/src/lib/contract.ts')
const missing = [
  'the staff workspace lives in its own repository; check it out at ../Judge-Portal to compare its contract copy',
] as const

type Contract = {
  JUDGE_ROUTES: {
    projects: string
    topFive: string
    reviews: string
    review: (id: string) => string
    download: string
  }
  REVIEW_LIMITS: {
    bodyMin: number
    bodyMax: number
    scoreMin: number
    scoreMax: number
    scoreDecimals: number
  }
  ME_ROUTE: string
  INSTITUTION_ROUTE: string
  REVIEW_ROUTES: {
    entries: string
    registrations: string
    settings: string
    participants: string
    participant: (id: string) => string
    teams: string
    team: (id: string) => string
    teamLeader: (id: string) => string
    teamEntry: (id: string) => string
    teamMember: (teamId: string, userId: string) => string
    shortlist: (id: string) => string
  }
  SHORTLIST_LIMITS: {
    thresholdMin: number
    thresholdMax: number
    thresholdDecimals: number
    minimumScores: number
  }
  TOP_FIVE: number
}

async function contract(): Promise<Contract> {
  return import(`file://${contractFile}`)
}

test('the judge app calls routes the API actually serves', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { JUDGE_ROUTES } = await contract()

  const controller = read('api/src/judge/judge.controller.ts')
  const prefix = /@Controller\('([^']+)'\)/.exec(controller)
  assert.ok(
    prefix,
    'judge.controller.ts no longer declares a controller prefix',
  )
  const base = `/${prefix[1]}`

  for (const [method, path] of [
    ['Get', 'projects'],
    ['Get', 'top-five'],
    ['Get', 'reviews'],
    ['Put', 'reviews/:submissionId'],
  ] as const)
    assert.ok(
      controller.includes(`@${method}('${path}')`),
      `judge.controller.ts no longer declares @${method}('${path}')`,
    )

  assert.equal(
    JUDGE_ROUTES.projects,
    `${base}/projects`,
    `the judge app asks for ${JUDGE_ROUTES.projects} but the API serves ${base}/projects`,
  )
  assert.equal(
    JUDGE_ROUTES.topFive,
    `${base}/top-five`,
    `the judge app asks for ${JUDGE_ROUTES.topFive} but the API serves ${base}/top-five`,
  )
  assert.equal(
    JUDGE_ROUTES.reviews,
    `${base}/reviews`,
    `the judge app asks for ${JUDGE_ROUTES.reviews} but the API serves ${base}/reviews`,
  )
  assert.equal(
    JUDGE_ROUTES.review('entry-1'),
    `${base}/reviews/entry-1`,
    'the judge app builds a different review path than the API serves',
  )
})

test('the judge app downloads through the route the API exposes', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { JUDGE_ROUTES } = await contract()

  const uploads = read('api/src/uploads/uploads.controller.ts')
  assert.ok(
    /@Post\('download'\)/.test(uploads),
    'uploads.controller.ts no longer exposes POST download',
  )
  assert.equal(
    JUDGE_ROUTES.download,
    '/uploads/download',
    `the judge app downloads from ${JUDGE_ROUTES.download}, but the API serves /uploads/download`,
  )
  assert.match(
    read('api/src/uploads/uploads.service.ts'),
    /Promise<\{ url: string; name: string \}>/,
    'the judge app saves the deck under the name the download response returns',
  )
})

test('the judge app enforces the bounds the API enforces', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { REVIEW_LIMITS } = await contract()

  const api = read('api/src/judge/judge.ts')
  const body = /body: \{ min: (\d+), max: (\d+) \}/.exec(api)
  const score = /score: \{ min: (\d+), max: (\d+), decimals: (\d+) \}/.exec(api)
  assert.ok(
    body && score,
    'api/src/judge/judge.ts no longer declares review bounds',
  )

  assert.deepEqual(
    [String(REVIEW_LIMITS.bodyMin), String(REVIEW_LIMITS.bodyMax)],
    [body[1], body[2]],
    `judge-app body limits are ${REVIEW_LIMITS.bodyMin}-${REVIEW_LIMITS.bodyMax} but the API answers ${body[1]}-${body[2]}`,
  )
  assert.deepEqual(
    [String(REVIEW_LIMITS.scoreMin), String(REVIEW_LIMITS.scoreMax)],
    [score[1], score[2]],
    `judge-app score limits are ${REVIEW_LIMITS.scoreMin}-${REVIEW_LIMITS.scoreMax} but the API answers ${score[1]}-${score[2]}`,
  )
  assert.deepEqual(
    [String(REVIEW_LIMITS.scoreDecimals)],
    [score[3]],
    `judge-app keeps ${REVIEW_LIMITS.scoreDecimals} decimals but the API keeps ${score[3]}`,
  )
})

test('every field the judge app reads is still a submission column', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])

  const block = /export type SubmittedProject = \{([\s\S]*?)\n\}/.exec(
    readFileSync(contractFile, 'utf8'),
  )
  assert.ok(block, 'contract.ts no longer declares SubmittedProject')
  const fields = [...block[1].matchAll(/^\s{2}([a-z_]+):/gm)].map((m) => m[1])
  assert.ok(fields.length > 0, 'SubmittedProject has no readable fields')

  const shared = read('shared/portal/field-rules.ts')
  const absent = fields.filter((field) => !shared.includes(field))
  assert.deepEqual(
    absent,
    [],
    `the judge app reads ${absent.join(', ')} but shared/portal/field-rules.ts no longer defines those columns`,
  )
})

test('the staff app calls the review and role routes the API serves', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { ME_ROUTE, REVIEW_ROUTES } = await contract()

  const controller = read('api/src/review/review.controller.ts')
  const prefix = /@Controller\('([^']+)'\)/.exec(controller)
  assert.ok(
    prefix,
    'review.controller.ts no longer declares a controller prefix',
  )
  const base = `/${prefix[1]}`

  for (const [method, path] of [
    ['Get', 'entries'],
    ['Get', 'registrations'],
    ['Get', 'participants'],
    ['Patch', 'participants/:userId'],
    ['Delete', 'participants/:userId'],
    ['Post', 'teams'],
    ['Patch', 'teams/:teamId'],
    ['Delete', 'teams/:teamId'],
    ['Put', 'teams/:teamId/leader'],
    ['Delete', 'teams/:teamId/entry'],
    ['Put', 'teams/:teamId/members/:userId'],
    ['Delete', 'teams/:teamId/members/:userId'],
    ['Get', 'settings'],
    ['Put', 'settings'],
    ['Put', 'shortlist/:submissionId'],
    ['Delete', 'shortlist/:submissionId'],
  ] as const)
    assert.ok(
      controller.includes(`@${method}('${path}')`),
      `review.controller.ts no longer declares @${method}('${path}')`,
    )

  assert.equal(
    REVIEW_ROUTES.entries,
    `${base}/entries`,
    `the staff app asks for ${REVIEW_ROUTES.entries} but the API serves ${base}/entries`,
  )
  assert.equal(
    REVIEW_ROUTES.registrations,
    `${base}/registrations`,
    `the staff app asks for ${REVIEW_ROUTES.registrations} but the API serves ${base}/registrations`,
  )
  assert.equal(
    REVIEW_ROUTES.settings,
    `${base}/settings`,
    `the staff app asks for ${REVIEW_ROUTES.settings} but the API serves ${base}/settings`,
  )
  assert.equal(
    REVIEW_ROUTES.shortlist('entry-1'),
    `${base}/shortlist/entry-1`,
    'the staff app builds a different shortlist path than the API serves',
  )
  assert.equal(
    REVIEW_ROUTES.participants,
    `${base}/participants`,
    `the staff app asks for ${REVIEW_ROUTES.participants} but the API serves ${base}/participants`,
  )
  assert.equal(
    REVIEW_ROUTES.participant('entry-1'),
    `${base}/participants/entry-1`,
    'the staff app builds a different participant path than the API serves',
  )
  assert.equal(
    REVIEW_ROUTES.teams,
    `${base}/teams`,
    `the staff app asks for ${REVIEW_ROUTES.teams} but the API serves ${base}/teams`,
  )
  assert.equal(
    REVIEW_ROUTES.team('team-1'),
    `${base}/teams/team-1`,
    'the staff app builds a different team path than the API serves',
  )
  assert.equal(
    REVIEW_ROUTES.teamLeader('team-1'),
    `${base}/teams/team-1/leader`,
    'the staff app builds a different leader path than the API serves',
  )
  assert.equal(
    REVIEW_ROUTES.teamEntry('team-1'),
    `${base}/teams/team-1/entry`,
    'the staff app builds a different entry path than the API serves',
  )
  assert.equal(
    REVIEW_ROUTES.teamMember('team-1', 'user-1'),
    `${base}/teams/team-1/members/user-1`,
    'the staff app builds a different member path than the API serves',
  )

  const participants = await contract()
  const service = read('api/src/review/review.service.ts')
  const cap = /MAX_PARTICIPANTS_PAGE_SIZE = (\d+)/.exec(service)
  assert.ok(cap, 'review.service.ts no longer declares a participants page cap')
  assert.ok(
    participants.PARTICIPANTS_PAGE_SIZE >= 1 &&
      participants.PARTICIPANTS_PAGE_SIZE <= Number(cap[1]),
    `the staff app asks for ${participants.PARTICIPANTS_PAGE_SIZE} groups per page, outside the API's 1-${cap[1]}`,
  )

  const account = read('api/src/account/account.controller.ts')
  assert.ok(
    account.includes("@Get('me')"),
    'account.controller.ts no longer exposes GET me',
  )
  assert.equal(
    ME_ROUTE,
    '/me',
    `the staff app asks for ${ME_ROUTE} but the API serves /me`,
  )
})

test('the staff app sends the roster filters the API reads', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const contractSource = readFileSync(contractFile, 'utf8')
  const adminApi = readFileSync(
    join(root, '..', 'Judge-Portal/src/lib/adminApi.ts'),
    'utf8',
  )
  const service = read('api/src/review/review.service.ts')
  const schema = read('supabase/schemas/roster-filters.sql')

  for (const [label, field, parameter] of [
    ['team membership', 'onTeam', 'p_on_team'],
    ['smallest team size', 'minSize', 'p_min_size'],
    ['largest team size', 'maxSize', 'p_max_size'],
    ['leaders only', 'leadersOnly', 'p_leaders_only'],
    ['entry status', 'entryStatus', 'p_entry_status'],
    ['problem statement', 'trackId', 'p_track_id'],
  ] as const) {
    assert.ok(
      contractSource.includes(`${field}:`),
      `the staff app no longer declares the ${label} filter (${field})`,
    )
    assert.ok(
      service.includes(`query.${field}`),
      `review.service.ts no longer reads the ${label} filter from query.${field}`,
    )
    assert.ok(
      schema.includes(parameter),
      `roster-filters.sql no longer takes the ${label} filter as ${parameter}`,
    )
  }

  assert.ok(
    adminApi.includes('memberLimit'),
    'the staff app no longer asks for a member cap, which an export needs',
  )
  assert.ok(
    service.includes('query.memberLimit'),
    'review.service.ts no longer reads a member cap from query.memberLimit',
  )
  assert.ok(
    schema.includes('p_member_limit'),
    'roster-filters.sql no longer takes a member cap as p_member_limit',
  )

  const memberPage = read('supabase/schemas/roster-member-page.sql')
  assert.ok(
    adminApi.includes('memberOffset'),
    'the staff app no longer asks for a teamless member offset, which its pager needs',
  )
  assert.ok(
    service.includes('query.memberOffset'),
    'review.service.ts no longer reads a member offset from query.memberOffset',
  )
  assert.ok(
    memberPage.includes('p_member_offset'),
    'roster-member-page.sql no longer takes a member offset as p_member_offset',
  )
})

test('the staff app reads the institution catalogue the API serves', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { INSTITUTION_ROUTE } = await contract()

  const controller = read('api/src/institutions/institutions.controller.ts')
  const prefix = /@Controller\('([^']+)'\)/.exec(controller)
  assert.ok(
    prefix,
    'institutions.controller.ts no longer declares a controller prefix',
  )
  assert.ok(
    controller.includes('@Get()'),
    'institutions.controller.ts no longer lists the catalogue on GET',
  )
  assert.equal(
    INSTITUTION_ROUTE,
    `/${prefix[1]}`,
    `the staff app reads ${INSTITUTION_ROUTE} but the API serves /${prefix[1]}`,
  )
})

test('this repository keeps no second judging UI', () => {
  for (const retired of [
    'src/pages/portal/judge.astro',
    'src/features/portal/components/JudgeDashboard.tsx',
    'src/features/portal/judgeApi.ts',
    'src/pages/portal/review.astro',
    'src/features/portal/components/OrganizerDashboard.tsx',
    'src/features/portal/reviewApi.ts',
  ])
    assert.equal(
      existsSync(join(root, retired)),
      false,
      `${retired} is back; the judging workspace lives in its own repository and must not be duplicated here`,
    )
})

test('the client base URL and the API version prefix still meet', () => {
  const app = read('api/src/app.ts')
  assert.match(
    app,
    /setGlobalPrefix\('v1'/,
    'the API no longer serves under /v1, so the configured base URL and these paths no longer meet',
  )
  const client = read('src/features/portal/http.ts')
  assert.ok(
    !/['"`]\/v1\//.test(client),
    'http.ts added a /v1 to a path again; the configured base already carries it',
  )
})

test('the staff app names the challenges the portal defines', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { PROBLEM_STATEMENTS } = await contract()
  const rules = read('shared/portal/field-rules.ts')
  for (const statement of PROBLEM_STATEMENTS) {
    assert.ok(
      rules.includes(`id: '${statement.id}'`),
      `the portal no longer defines the ${statement.id} challenge`,
    )
    assert.ok(
      rules.includes(statement.title),
      `the portal renamed the ${statement.id} challenge, so the staff app shows a stale title`,
    )
  }
})

test('the judge app holds the shortlist bounds the API and the schema hold', async (t) => {
  if (!existsSync(contractFile)) return t.skip(missing[0])
  const { SHORTLIST_LIMITS, TOP_FIVE } = await contract()

  const api = read('api/src/review/review.ts')
  const rule = /threshold: \{ min: (\d+), max: (\d+), decimals: (\d+) \}/.exec(
    api,
  )
  assert.ok(
    rule,
    'api/src/review/review.ts no longer declares the auto-shortlist threshold bounds',
  )

  assert.deepEqual(
    [
      String(SHORTLIST_LIMITS.thresholdMin),
      String(SHORTLIST_LIMITS.thresholdMax),
      String(SHORTLIST_LIMITS.thresholdDecimals),
    ],
    [rule[1], rule[2], rule[3]],
    `the staff app allows a ${SHORTLIST_LIMITS.thresholdMin}-${SHORTLIST_LIMITS.thresholdMax} threshold with ${SHORTLIST_LIMITS.thresholdDecimals} decimals, but the API allows ${rule[1]}-${rule[2]} with ${rule[3]}`,
  )

  const schema = read('supabase/schemas/shortlist.sql')
  const minimum =
    /portal_shortlist_min_scores\(\) returns integer[\s\S]*?select (\d+)/.exec(
      schema,
    )
  assert.ok(
    minimum,
    'shortlist.sql no longer serves the score minimum the rule needs',
  )
  assert.equal(
    String(SHORTLIST_LIMITS.minimumScores),
    minimum[1],
    `the staff app says a mean needs ${SHORTLIST_LIMITS.minimumScores} scores but the schema serves ${minimum[1]}`,
  )

  const judge = read('api/src/judge/judge.ts')
  const cap = /TOP_FIVE = (\d+)/.exec(judge)
  assert.ok(cap, 'api/src/judge/judge.ts no longer caps a top five')
  assert.equal(
    String(TOP_FIVE),
    cap[1],
    `the staff app shows ${TOP_FIVE} ranked entries but the API shows ${cap[1]}`,
  )
})
