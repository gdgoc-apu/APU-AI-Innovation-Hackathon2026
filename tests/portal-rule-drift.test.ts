import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  PORTAL_PDF,
  problemStatements,
  uploadRules,
} from '../shared/portal/field-rules.ts'

/**
 * Some values legitimately live in two places because one of them cannot import the other: the published
 * problem statements versus the database check constraint, and the API's validation bounds versus the
 * column checks. These tests read the second home as text and fail naming both sides, so a change to one
 * copy cannot silently drift from the other.
 */

const root = join(import.meta.dirname, '..')

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8')
}

function assertSame(
  what: string,
  expected: readonly string[],
  actual: readonly string[],
  where: { mine: string; theirs: string },
): void {
  assert.deepEqual(
    [...actual].sort(),
    [...expected].sort(),
    `${what} drifted: ${where.mine} says ${expected.join(', ')} but ${where.theirs} says ${actual.join(', ')}`,
  )
}

test('the database accepts exactly the published problem statements', () => {
  const teams = read('supabase/schemas/teams.sql')
  const match = /track_id in \(([^)]*)\)/.exec(teams)
  assert.ok(match, 'teams.sql no longer declares the track check')
  const stored = [...match[1].matchAll(/'([^']*)'/g)].map((row) => row[1])
  const published = problemStatements.map((statement) => statement.id)
  assertSame('Problem statement ids', ['', ...published], stored, {
    mine: 'shared/portal/field-rules.ts',
    theirs: 'supabase/schemas/teams.sql',
  })
})

test('the file checks accept the extension the shared rules hand out', () => {
  const extension = PORTAL_PDF.extension.replace('.', '')
  for (const [file, column] of [
    ['supabase/schemas/portal.sql', 'deck_path'],
    ['supabase/schemas/profiles.sql', 'resume_path'],
  ] as const) {
    const source = read(file)
    const line = source.split('\n').find((row) => row.includes(`${column} ~`))
    assert.ok(line, `${file} no longer constrains ${column}`)
    const found = /\\\.([a-z0-9]+)\$/.exec(line)
    assert.ok(found, `${file} no longer pins an extension on ${column}`)
    assertSame(`The ${column} extension`, [extension], [found[1]], {
      mine: 'shared/portal/field-rules.ts PORTAL_PDF',
      theirs: `${file} ${column}`,
    })
  }
})

test('a judge note obeys the column that stores it', () => {
  const schema = read('supabase/schemas/judges.sql')
  const body = /char_length\(btrim\(body\)\) between (\d+) and (\d+)/.exec(
    schema,
  )
  const score = /score between (\d+) and (\d+)/.exec(schema)
  assert.ok(body && score, 'judges.sql no longer constrains notes and scores')

  const rules = read('api/src/judge/judge.ts')
  const bodyRule = /body: \{ min: (\d+), max: (\d+) \}/.exec(rules)
  const scoreRule = /score: \{ min: (\d+), max: (\d+), decimals: (\d+) \}/.exec(
    rules,
  )
  assert.ok(
    bodyRule && scoreRule,
    'api/src/judge/judge.ts no longer declares bounds',
  )

  assertSame(
    'Judge note length bounds',
    [body[1], body[2]],
    [bodyRule[1], bodyRule[2]],
    { mine: 'api/src/judge/judge.ts', theirs: 'supabase/schemas/judges.sql' },
  )
  assertSame(
    'Judge score bounds',
    [score[1], score[2]],
    [scoreRule[1], scoreRule[2]],
    { mine: 'api/src/judge/judge.ts', theirs: 'supabase/schemas/judges.sql' },
  )

  const precision = /score type numeric\(\d+, (\d+)\)/.exec(
    read('supabase/schemas/score-precision.sql'),
  )
  assert.ok(precision, 'score-precision.sql no longer widens the score column')
  assertSame('Judge score decimals', [scoreRule[3]], [precision[1]], {
    mine: 'api/src/judge/judge.ts',
    theirs: 'supabase/schemas/score-precision.sql',
  })
})

test('the upload limits are declared once', () => {
  const consumers = [...sourceFiles('src'), ...sourceFiles('api/src')]
  const offenders = consumers.filter((file) =>
    read(file).includes('application/pdf'),
  )
  assertSame(
    'Files that hard-code the PDF mime type outside the shared rules',
    [],
    offenders,
    {
      mine: 'shared/portal/field-rules.ts',
      theirs: 'src/ and api/src/',
    },
  )
  assert.ok(
    read('shared/portal/field-rules.ts').includes(PORTAL_PDF.mimeType),
    'shared/portal/field-rules.ts no longer holds the PDF mime type',
  )
  assertSame('Upload kinds', Object.keys(uploadRules), ['deck', 'resume'], {
    mine: 'shared/portal/field-rules.ts',
    theirs: 'shared/portal/field-rules.ts',
  })
})

test('the consent sentence exists in exactly one place', () => {
  const sentence =
    'I agree to the data privacy notice above and confirm these details are accurate.'
  const sources = [
    ...sourceFiles('src'),
    ...sourceFiles('api/src'),
    'shared/portal/notice.ts',
  ]
  const holders = sources.filter((file) => read(file).includes(sentence))
  assertSame(
    'Files holding the consent sentence',
    ['shared/portal/notice.ts'],
    holders,
    {
      mine: 'shared/portal/notice.ts',
      theirs: 'the rest of the repo',
    },
  )
})

test('the team schema and its upgrade define the same API', () => {
  // teams-upgrade.sql mirrors the function and policy definitions of teams.sql
  // because one file cannot run on the other's starting shape.
  const signatures = (path: string) => {
    const text = read(path)
    const functions = [
      ...text.matchAll(
        /create (?:or replace )?function\s+([a-z_]+\.[a-z_]+\([^)]*\))/g,
      ),
    ].map((match) => match[1]!.replace(/\s+/g, ''))
    const policies = [
      ...text.matchAll(/create policy ([a-z_]+) on ([a-z_.]+)/g),
    ].map((match) => `${match[1]} on ${match[2]}`)
    return { functions: functions.sort(), policies: policies.sort() }
  }
  const fresh = signatures('supabase/schemas/teams.sql')
  const upgrade = signatures('supabase/schemas/teams-upgrade.sql')
  assertSame(
    'Functions defined by teams.sql',
    fresh.functions,
    upgrade.functions,
    {
      mine: 'supabase/schemas/teams.sql',
      theirs: 'supabase/schemas/teams-upgrade.sql',
    },
  )
  assertSame(
    'Policies created by teams.sql',
    fresh.policies,
    upgrade.policies,
    {
      mine: 'supabase/schemas/teams.sql',
      theirs: 'supabase/schemas/teams-upgrade.sql',
    },
  )
})

test('the institution rule replaces the team functions it depends on', () => {
  const names = (path: string) =>
    [
      ...read(path).matchAll(
        /create (?:or replace )?function\s+([a-z_]+\.[a-z_]+)\(/g,
      ),
    ].map((match) => match[1]!)
  const team = names('supabase/schemas/teams.sql')
  const replacing = names('supabase/schemas/team-institution.sql')
  assert.deepEqual(
    replacing.filter((name) => team.includes(name)).sort(),
    [
      'portal_private.invite_preview',
      'portal_private.join_team',
      'public.portal_invite_preview',
    ],
    'team-institution.sql must replace the preview and the join that teams.sql declares',
  )
  assert.ok(
    replacing.includes('portal_private.guard_profile_institution'),
    'team-institution.sql no longer adds the profile institution guard',
  )
})

test('the organiser predicate is declared once', () => {
  const schemaFiles = readdirSync(join(root, 'supabase/schemas')).filter(
    (file) => file.endsWith('.sql'),
  )
  const declaring = schemaFiles.filter((file) =>
    read(join('supabase/schemas', file)).includes(
      'create function portal_private.is_organiser',
    ),
  )
  assertSame(
    'Files declaring the organiser predicate',
    ['team-institution.sql'],
    declaring,
    {
      mine: 'supabase/schemas/team-institution.sql',
      theirs: 'the rest of supabase/schemas',
    },
  )
  assert.match(
    read('supabase/schemas/team-institution.sql'),
    /create or replace function portal_private\.assert_organiser[\s\S]*portal_private\.is_organiser\(\)/,
    'assert_organiser no longer asks the shared predicate',
  )
})

test('the documented apply order runs the institution rules last', () => {
  const order = /`portal\.sql` →[^\n]*`team-institution\.sql`/.exec(
    read('docs/submission-portal.md'),
  )?.[0]
  assert.ok(order, 'docs/submission-portal.md no longer lists an apply order')
  const files = [...order.matchAll(/`([a-z-]+\.sql)`/g)].map((m) => m[1]!)
  assert.deepEqual(
    files.slice(-2),
    ['institutions.sql', 'team-institution.sql'],
    'team-institution.sql must be applied after institutions.sql',
  )
  assert.ok(
    files.indexOf('admin.sql') < files.indexOf('team-institution.sql'),
    'team-institution.sql replaces assert_organiser, so admin.sql must run first',
  )
})

function sourceFiles(directory: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(join(root, directory))) {
    const relative = join(directory, entry)
    const stats = statSync(join(root, relative))
    if (stats.isDirectory()) found.push(...sourceFiles(relative))
    else if (/\.(ts|tsx)$/.test(entry)) found.push(relative)
  }
  return found
}
