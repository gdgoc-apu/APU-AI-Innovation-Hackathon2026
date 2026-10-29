import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PORTAL_PDF,
  downloadFileName,
  isProblemStatementId,
  isUploadKind,
  fileNameFromKey,
  institutionNameProblems,
  institutionRules,
  offerAddInstitution,
  pdfFileProblem,
  problemStatements,
  profileRules,
  resolveUploadExtension,
  resumeProblems,
  storedFileName,
  uploadProblem,
  uploadRules,
  videoLinkProblem,
  validateProfileFields,
} from '../shared/portal/field-rules.ts'
import { tracks, teamSize } from '../src/features/hackathon/content.ts'
import {
  MAX_DECK_BYTES,
  trackOptions,
} from '../src/features/portal/validation.ts'

test('the published challenges and the shared problem statements are one list', () => {
  assert.deepEqual(
    tracks.map((track) => ({ id: track.id, title: track.title })),
    problemStatements.map((statement) => ({
      id: statement.id,
      title: statement.title,
    })),
  )
  assert.deepEqual(
    trackOptions,
    problemStatements.map((statement) => ({
      id: statement.id,
      label: statement.title,
    })),
  )
  for (const statement of problemStatements)
    assert.equal(isProblemStatementId(statement.id), true)
  assert.equal(isProblemStatementId('invented'), false)
  assert.equal(isProblemStatementId(''), false)
})

test('the team size rule has a single definition', () => {
  assert.deepEqual({ ...teamSize }, { min: 2, max: 5 })
})

test('an institution name is held to the bound the university field uses', () => {
  assert.deepEqual({ ...institutionRules.name }, { ...profileRules.university })
  assert.deepEqual(institutionNameProblems('  Asia Pacific University  '), [])
  assert.deepEqual(institutionNameProblems('A'), [
    'Institution name must be at least 2 characters.',
  ])
  assert.deepEqual(institutionNameProblems('   '), [
    'Institution name must be at least 2 characters.',
  ])
  assert.deepEqual(institutionNameProblems('x'.repeat(121)), [
    'Institution name must be 120 characters or fewer.',
  ])
})

test('adding a name is offered only when nothing matched', () => {
  assert.equal(
    offerAddInstitution('Institut Teknologi Baharu', { total: 0 }),
    true,
  )
  assert.equal(offerAddInstitution('A', { total: 0 }), false)
  assert.equal(offerAddInstitution('   ', { total: 0 }), false)
  assert.equal(offerAddInstitution('Asia Pacific', { total: 3 }), false)
})

test('profile fields are checked by the shared rules', () => {
  const valid = {
    icName: 'Nur Aisyah Rahman',
    university: 'Asia Pacific University',
    course: 'Computer Science',
    studyYear: '2',
    whatsapp: '+60123456789',
    consented: true,
  }
  assert.deepEqual(validateProfileFields(valid), [])

  assert.deepEqual(
    validateProfileFields({ ...valid, whatsapp: '0123456789' }),
    [
      `WhatsApp number must be in international format, for example ${profileRules.whatsapp.example}.`,
    ],
  )
  assert.equal(validateProfileFields({ ...valid, icName: ' ' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, university: 'A' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, course: 'A' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, studyYear: '0' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, studyYear: '9' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, studyYear: '2.5' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, studyYear: '' }).length, 1)
  assert.deepEqual(validateProfileFields({ ...valid, consented: false }), [
    'Confirm that you agree to the data privacy notice.',
  ])
  assert.equal(
    validateProfileFields({ ...valid, icName: 'x'.repeat(81) }).length,
    1,
  )
})

test('a profile is saved only with a resume attached', () => {
  assert.deepEqual(resumeProblems(null), [
    'Attach your resume as a PDF before you save.',
  ])
  assert.deepEqual(resumeProblems('user/resume.pdf'), [])
})

test('the PDF rule is shared and states the size limit once', () => {
  assert.equal(MAX_DECK_BYTES, PORTAL_PDF.maxBytes)
  assert.equal(
    pdfFileProblem({
      name: 'deck.pdf',
      size: 1024,
      type: PORTAL_PDF.mimeType,
    }),
    null,
  )
  assert.equal(
    pdfFileProblem({ name: 'deck.html', size: 1024, type: 'text/html' }),
    'not-pdf',
  )
  assert.equal(
    pdfFileProblem({
      name: 'deck.pdf',
      size: PORTAL_PDF.maxBytes + 1,
      type: PORTAL_PDF.mimeType,
    }),
    'too-large',
  )
  assert.equal(
    pdfFileProblem({ name: 'deck.pdf', size: 0, type: PORTAL_PDF.mimeType }),
    'too-large',
  )
})

test('the published file kinds carry their own limits and types', () => {
  assert.deepEqual(Object.keys(uploadRules).sort(), ['deck', 'resume'])
  assert.equal(uploadRules.deck.maxBytes, PORTAL_PDF.maxBytes)
  assert.equal(uploadRules.deck.mimeTypes[0], PORTAL_PDF.mimeType)
})

test('a file is judged against its own kind, not against the PDF rules', () => {
  assert.equal(isUploadKind('resume'), true)
  assert.equal(isUploadKind('video'), false)
  assert.equal(isUploadKind('pitch-decks'), false)
  assert.equal(
    uploadProblem('resume', {
      name: 'cv.pdf',
      size: 2048,
      type: 'application/pdf',
    }),
    null,
  )
  assert.equal(
    uploadProblem('resume', { name: 'cv.mp4', size: 1024, type: 'video/mp4' }),
    'wrong-type',
  )
  assert.equal(
    uploadProblem('deck', {
      name: 'deck.pdf',
      size: 0,
      type: 'application/pdf',
    }),
    'empty',
  )
  assert.equal(
    uploadProblem('deck', {
      name: 'deck.pdf',
      size: 11 * 1024 * 1024,
      type: 'application/pdf',
    }),
    'too-large',
  )
  assert.equal(
    uploadProblem('everything', { name: 'a.pdf', size: 1 }),
    'unknown-kind',
  )
})

test('an object key carries the original file name', () => {
  assert.equal(
    storedFileName('My Resume (final).pdf', '.pdf'),
    'My-Resume-final.pdf',
  )
  assert.equal(storedFileName('cv.pdf', '.pdf'), 'cv.pdf')
  assert.equal(
    storedFileName('../../etc/passwd.pdf', '.pdf'),
    'etc-passwd.pdf',
    'a name can never climb out of its own folder',
  )
  assert.equal(storedFileName('   .pdf', '.pdf'), '', 'nothing usable is kept')
  assert.equal(
    storedFileName(`${'a'.repeat(200)}.pdf`, '.pdf').length,
    64,
    'a key stays short: 60 characters of stem plus the extension',
  )
  assert.equal(storedFileName('CV.PDF', '.pdf'), 'CV.pdf')
})

test('the name a key carries is read back, or reported absent', () => {
  const id = '3f2a1b90-0000-4000-8000-abcdefabcdef'
  assert.equal(
    fileNameFromKey(`user-id/${id}-My-Resume-final.pdf`),
    'My-Resume-final.pdf',
  )
  assert.equal(
    fileNameFromKey(`user-id/${id}.pdf`),
    null,
    'a key stored before names were kept reports no name',
  )
  assert.equal(fileNameFromKey('not-a-key.pdf'), null)
})

test('a download takes the name the key carries, else the kind default', () => {
  const id = '3f2a1b90-0000-4000-8000-abcdefabcdef'
  assert.equal(
    downloadFileName('deck', `user-id/${id}-My-Deck-final.pdf`),
    'My-Deck-final.pdf',
  )
  assert.equal(downloadFileName('deck', `user-id/${id}.pdf`), 'pitch-deck.pdf')
  assert.equal(downloadFileName('resume', `user-id/${id}.pdf`), 'resume.pdf')
})

test('a demo video is a YouTube or Google Drive link, not a file', () => {
  assert.equal(videoLinkProblem(''), null)
  assert.equal(
    videoLinkProblem('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    null,
  )
  assert.equal(videoLinkProblem('https://youtu.be/dQw4w9WgXcQ'), null)
  assert.equal(videoLinkProblem('https://youtube.com/shorts/dQw4w9WgXcQ'), null)
  assert.equal(
    videoLinkProblem('https://drive.google.com/file/d/abc123XYZ_-/view'),
    null,
  )
  assert.equal(videoLinkProblem('https://vimeo.com/12345'), 'unsupported')
  assert.equal(
    videoLinkProblem('https://www.youtube.com/watch?v='),
    'unsupported',
  )
  assert.equal(
    videoLinkProblem('https://drive.google.com/drive/folders/abc'),
    'unsupported',
  )
  assert.equal(videoLinkProblem('demo.mp4'), 'unsupported')
})

test('the stored file extension comes from the allowed list, not the name', () => {
  assert.equal(resolveUploadExtension('deck', 'Talk.PDF'), '.pdf')
  assert.equal(resolveUploadExtension('deck', 'deck.exe'), null)
  assert.equal(resolveUploadExtension('resume', 'cv'), null)
})
