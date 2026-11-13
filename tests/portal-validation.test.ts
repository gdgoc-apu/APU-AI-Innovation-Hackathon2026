import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyDraft,
  isAccepting,
  isHttpsUrl,
  validateDeck,
  validateDraft,
  malaysiaDateTimeInput,
} from '../src/features/portal/validation.ts'
import { differentInstitution } from '../src/features/portal/teams.ts'
import {
  submissionDeadline,
  milestones,
} from '../src/features/hackathon/content.ts'

test('the published submission milestone and Malaysia-time settings input agree', () => {
  assert.equal(
    milestones.find((item) => item.id === 'submission')?.dateTime,
    submissionDeadline,
  )
  assert.equal(malaysiaDateTimeInput(submissionDeadline), '2026-11-13T12:00')
  assert.equal(
    malaysiaDateTimeInput('2026-11-10T15:59:00Z'),
    '2026-11-10T23:59',
  )
  assert.equal(malaysiaDateTimeInput(null), '')
  assert.equal(malaysiaDateTimeInput('invalid'), '')
})

test('drafts can be incomplete but final entries require the project fields', () => {
  assert.deepEqual(validateDraft(emptyDraft), [])
  assert.equal(validateDraft(emptyDraft, true).length, 7)
  const complete = {
    ...emptyDraft,
    team_name: 'Team A',
    project_title: 'Campus AI',
    track_id: 'human',
    summary:
      'A working prototype that helps students navigate their campus more easily.',
    repository_url: 'https://github.com/team/project',
    website_url: 'https://campus-ai.example.com',
    demo_url: 'https://youtu.be/dQw4w9WgXcQ',
  }
  assert.deepEqual(validateDraft(complete, true), [])
  assert.deepEqual(validateDraft({ ...complete, website_url: '' }, true), [
    'Add your deployed website demo URL.',
  ])
  assert.deepEqual(validateDraft({ ...complete, demo_url: '' }, true), [
    'Add your demo video link.',
  ])
})
test('a deployed website link may be empty in a draft but must be HTTPS', () => {
  assert.deepEqual(validateDraft({ ...emptyDraft, website_url: '' }), [])
  assert.deepEqual(
    validateDraft({ ...emptyDraft, website_url: 'https://any-host.app/' }),
    [],
  )
  for (const url of [
    'http://campus-ai.example.com',
    'not a link',
    `https://example.com/${'x'.repeat(500)}`,
  ])
    assert.equal(validateDraft({ ...emptyDraft, website_url: url }).length, 1)
})
test('rejects executable, insecure, and credential-bearing links', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,test',
    'http://example.com',
    'https://user:password@example.com',
    'not a link',
  ])
    assert.equal(isHttpsUrl(url), false)
  assert.equal(isHttpsUrl('https://github.com/team/project'), true)
})
test('rejects oversized fields and unknown tracks before network requests', () => {
  assert.equal(
    validateDraft({
      ...emptyDraft,
      team_name: 'x'.repeat(81),
      track_id: 'invented',
    }).length,
    2,
  )
})
test('a submission window requires an enabled flag and future deadline', () => {
  const now = Date.parse('2026-10-26T12:00:00Z')
  assert.equal(
    isAccepting({ submissions_open: true, deadline: null }, now),
    false,
  )
  assert.equal(
    isAccepting(
      { submissions_open: true, deadline: '2026-10-26T12:00:00Z' },
      now,
    ),
    false,
  )
  assert.equal(
    isAccepting(
      { submissions_open: false, deadline: '2027-01-01T00:00:00Z' },
      now,
    ),
    false,
  )
  assert.equal(
    isAccepting(
      { submissions_open: true, deadline: '2027-01-01T00:00:00Z' },
      now,
    ),
    true,
  )
})
test('PDF validation checks the signature, MIME type, extension, and limit', async () => {
  await validateDeck(
    new File(['%PDF-1.7\n'], 'deck.pdf', { type: 'application/pdf' }),
  )
  await assert.rejects(
    validateDeck(
      new File(['not a PDF'], 'deck.pdf', { type: 'application/pdf' }),
    ),
  )
  await assert.rejects(
    validateDeck(new File(['%PDF-1.7'], 'deck.html', { type: 'text/html' })),
  )
  await assert.rejects(
    validateDeck(
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'deck.pdf', {
        type: 'application/pdf',
      }),
    ),
  )
})

test('an invite is judged against the participant institution', () => {
  const preview = {
    team_name: 'Alpha Builders',
    track_id: 'human',
    institution: 'Asia Pacific University of Technology & Innovation (APU)',
  }
  const apu = preview.institution
  const sunway = 'Sunway University'
  assert.equal(differentInstitution(preview, apu), false)
  assert.equal(differentInstitution(preview, sunway), true)
  assert.equal(
    differentInstitution({ ...preview, institution: '' }, sunway),
    false,
  )
  assert.equal(differentInstitution(preview, ''), false)
})
