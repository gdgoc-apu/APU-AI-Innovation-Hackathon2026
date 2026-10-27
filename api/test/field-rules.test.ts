import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PORTAL_PDF,
  problemStatements,
  teamSize,
  validateProfileFields,
} from '../../shared/portal/field-rules'

const valid = {
  icName: 'Nur Aisyah Rahman',
  university: 'Asia Pacific University',
  course: 'Computer Science',
  studyYear: '2',
  whatsapp: '+60123456789',
  consented: true,
}

test('the API build compiles the field rules the browser uses', () => {
  assert.deepEqual(validateProfileFields(valid), [])
  assert.deepEqual(
    validateProfileFields({ ...valid, whatsapp: '0123456789' }),
    [
      'WhatsApp number must be in international format, for example +60123456789.',
    ],
  )
  assert.deepEqual(validateProfileFields({ ...valid, consented: false }), [
    'Confirm that you agree to the data privacy notice.',
  ])
  assert.equal(validateProfileFields({ ...valid, studyYear: '0' }).length, 1)
  assert.equal(validateProfileFields({ ...valid, icName: '' }).length, 1)
})

test('the API build sees the published problem statements and team size', () => {
  assert.deepEqual(
    problemStatements.map((statement) => statement.id),
    ['human', 'campus', 'open'],
  )
  assert.deepEqual({ ...teamSize }, { min: 2, max: 5 })
  assert.equal(PORTAL_PDF.maxBytes, 10 * 1024 * 1024)
})
