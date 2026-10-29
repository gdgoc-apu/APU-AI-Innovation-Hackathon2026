import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchInstitutions } from '../shared/portal/institutions.ts'

const catalogue = [
  'Asia Pacific University of Technology & Innovation (APU)',
  'Universiti Malaya (UM)',
  'Universiti Kebangsaan Malaysia (UKM)',
  'Universiti Teknologi Malaysia (UTM)',
  'AIMST University',
  'Sunway University College',
  'Universiti Islam Antarabangsa Sultan Abdul Halim Mu’adzam Shah (Unishams)',
]

test('a search offers the institutions it matches', async (t) => {
  await t.test('an acronym finds its institution', () => {
    assert.deepEqual(searchInstitutions(catalogue, 'apu').names, [
      'Asia Pacific University of Technology & Innovation (APU)',
    ])
    assert.equal(
      searchInstitutions(catalogue, 'ukm').names[0],
      'Universiti Kebangsaan Malaysia (UKM)',
    )
  })

  await t.test('a prefix ranks above a match in the middle', () => {
    const { names } = searchInstitutions(catalogue, 'universiti')
    assert.equal(names.length, 4)
    assert.ok(names.every((name) => name.startsWith('Universiti')))
  })

  await t.test('case, accents and punctuation do not matter', () => {
    for (const query of ['UNIVERSITI', 'universiti ', 'unïversiti'])
      assert.equal(searchInstitutions(catalogue, query).names.length, 4, query)
  })

  await t.test('an ampersand reads as the word it stands for', () => {
    assert.equal(
      searchInstitutions(catalogue, 'technology and innovation').names[0],
      'Asia Pacific University of Technology & Innovation (APU)',
    )
  })

  await t.test('every word of a multi-word query must appear', () => {
    assert.deepEqual(
      searchInstitutions(catalogue, 'universiti malaysia').names,
      [
        'Universiti Kebangsaan Malaysia (UKM)',
        'Universiti Teknologi Malaysia (UTM)',
      ],
    )
  })

  await t.test('a query that matches nothing offers nothing', () => {
    assert.deepEqual(searchInstitutions(catalogue, 'zzz'), {
      total: 0,
      names: [],
    })
  })

  await t.test('an empty query offers the list from the top', () => {
    assert.deepEqual(searchInstitutions(catalogue, '   ', 3), {
      total: catalogue.length,
      names: catalogue.slice(0, 3),
    })
  })

  await t.test('the total counts matches the limit hides', () => {
    const { names, total } = searchInstitutions(catalogue, 'universiti', 2)
    assert.equal(total, 4)
    assert.equal(names.length, 2)
  })

  await t.test('equal ranks order alphabetically', () => {
    const names = [
      'Sunway University College',
      'Sunway College',
      'AIMST University',
    ]
    assert.deepEqual(searchInstitutions(names, 'sunway').names, [
      'Sunway College',
      'Sunway University College',
    ])
  })
})
