import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applySchema,
  createPortalDatabase,
  type PortalDatabase,
} from './portal-db.ts'

const leader = '11111111-1111-4111-8111-111111111111'
const apu = '44444444-4444-4444-8444-444444444444'
const elsewhere = '55555555-5555-4555-8555-555555555555'

const canonicalApu = 'Asia Pacific University of Technology & Innovation (APU)'

const fold = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

async function actAs(portal: PortalDatabase, id: string, anonymous = false) {
  await portal.db.exec('reset role')
  await portal.db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
    [id, JSON.stringify({ is_anonymous: anonymous })],
  )
  await portal.db.exec(`set role ${anonymous ? 'anon' : 'authenticated'}`)
}

async function insertProfile(
  portal: PortalDatabase,
  userId: string,
  university: string,
) {
  return portal.db.query(
    `insert into public.portal_profiles (user_id, ic_name, university, course, study_year, whatsapp)
     values ($1, 'Test Participant', $2, 'Computer Science', 2, '+60123456789')`,
    [userId, university],
  )
}

async function catalogue(portal: PortalDatabase) {
  await portal.db.exec('reset role')
  const rows = await portal.db.query<{ name: string }>(
    'select name from public.portal_institutions order by name',
  )
  return rows.rows.map((row) => row.name)
}

test('the institution catalogue, its seed, and the profile reference', async (t) => {
  const portal = await createPortalDatabase([leader])
  const { db } = portal
  t.after(() => db.close())

  await applySchema(db, 'portal.sql')
  await applySchema(db, 'profiles.sql')
  await applySchema(db, 'teams.sql')
  await applySchema(db, 'institutions.sql')

  await t.test('a participant reads the seeded catalogue', async () => {
    await actAs(portal, leader)
    const rows = await db.query<{ count: number }>(
      'select count(*)::int as count from public.portal_institutions',
    )
    assert.ok(rows.rows[0]!.count >= 400, `seeded ${rows.rows[0]!.count}`)
    const listed = await db.query<{ name: string }>(
      `select name from public.portal_institutions where name in ($1, 'Universiti Malaya (UM)')`,
      [canonicalApu],
    )
    assert.equal(listed.rows.length, 2)
  })

  await t.test('an anonymous caller reads nothing', async () => {
    await actAs(portal, leader, true)
    await assert.rejects(
      db.query('select name from public.portal_institutions'),
    )
  })

  await t.test('the seed carries no folded duplicates or markup', async () => {
    const rows = await catalogue(portal)
    assert.equal(new Set(rows.map(fold)).size, rows.length)
    for (const name of rows) {
      assert.doesNotMatch(name, /&[a-z#0-9]+;/i, name)
      assert.equal(name, name.replace(/\s+/g, ' ').trim())
    }
  })

  await t.test('a near-duplicate name is refused', async () => {
    await db.exec('reset role')
    for (const spelling of ['aimst  UNIVERSITY', '  AIMST   University  '])
      await assert.rejects(
        db.query('insert into public.portal_institutions (name) values ($1)', [
          spelling,
        ]),
        /duplicate key/,
      )
    const stored = await catalogue(portal)
    assert.equal(
      stored.filter((name) => fold(name) === 'aimst university').length,
      1,
    )
  })

  await t.test(
    'a profile stores an institution from the catalogue',
    async () => {
      await actAs(portal, leader)
      await insertProfile(portal, leader, canonicalApu)
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [leader],
        ),
        canonicalApu,
      )
    },
  )

  await t.test(
    'a profile refuses an institution that is not listed',
    async () => {
      await actAs(portal, leader)
      await assert.rejects(
        db.query(
          `update public.portal_profiles set university = 'Nowhere University' where user_id = $1`,
          [leader],
        ),
        /foreign key/,
      )
    },
  )

  await t.test(
    'a participant adds an institution that is missing',
    async () => {
      await actAs(portal, leader)
      const added = await db.query<{ name: string }>(
        `select public.portal_add_institution('Institut Teknologi Baharu') as name`,
      )
      assert.equal(added.rows[0]!.name, 'Institut Teknologi Baharu')
      assert.ok((await catalogue(portal)).includes('Institut Teknologi Baharu'))
      assert.equal(
        await portal.scalar(
          'select added_by as value from public.portal_institutions where name = $1',
          ['Institut Teknologi Baharu'],
        ),
        leader,
      )
      await actAs(portal, leader)
      await db.query(
        'update public.portal_profiles set university = $1 where user_id = $2',
        ['Institut Teknologi Baharu', leader],
      )
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [leader],
        ),
        'Institut Teknologi Baharu',
      )
    },
  )

  await t.test(
    'a re-spelled name comes back as the entry that already exists',
    async () => {
      await actAs(portal, leader)
      const first = await db.query<{ name: string }>(
        `select public.portal_add_institution('Kolej Ujian Baharu') as name`,
      )
      const again = await db.query<{ name: string }>(
        `select public.portal_add_institution('  kolej   UJIAN baharu ') as name`,
      )
      assert.equal(first.rows[0]!.name, 'Kolej Ujian Baharu')
      assert.equal(again.rows[0]!.name, 'Kolej Ujian Baharu')
      const rows = (await catalogue(portal)).filter(
        (name) => fold(name) === fold('Kolej Ujian Baharu'),
      )
      assert.deepEqual(rows, ['Kolej Ujian Baharu'])
    },
  )

  await t.test('a blank, short or overlong name is refused', async () => {
    await actAs(portal, leader)
    const before = (await catalogue(portal)).length
    await assert.rejects(
      db.query(`select public.portal_add_institution('   ')`),
      /at least 2 characters/,
    )
    await assert.rejects(
      db.query(`select public.portal_add_institution('A')`),
      /at least 2 characters/,
    )
    await assert.rejects(
      db.query('select public.portal_add_institution($1)', ['x'.repeat(121)]),
      /120 characters or fewer/,
    )
    assert.equal((await catalogue(portal)).length, before)
  })

  await t.test('an anonymous caller cannot add an entry', async () => {
    await actAs(portal, leader, true)
    await assert.rejects(
      db.query(`select public.portal_add_institution('Anonymous College')`),
    )

    await db.exec('reset role')
    await db.query(
      `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`,
      [leader, JSON.stringify({ is_anonymous: true })],
    )
    await db.exec('set role authenticated')
    await assert.rejects(
      db.query(`select public.portal_add_institution('Anonymous College')`),
      /Sign in with a participant account/,
    )
    assert.ok(!(await catalogue(portal)).includes('Anonymous College'))
  })

  await t.test('a participant cannot rename or delete an entry', async () => {
    await actAs(portal, leader)
    await assert.rejects(
      db.query(
        `update public.portal_institutions set name = 'Renamed' where name = $1`,
        [canonicalApu],
      ),
      /permission denied/,
    )
    await assert.rejects(
      db.query('delete from public.portal_institutions where name = $1', [
        canonicalApu,
      ]),
      /permission denied/,
    )
  })
})

test('a registration captured before the catalogue keeps its institution', async (t) => {
  const portal = await createPortalDatabase([apu, elsewhere])
  const { db } = portal
  t.after(() => db.close())

  await applySchema(db, 'portal.sql')
  await applySchema(db, 'profiles.sql')
  await insertProfile(portal, apu, 'Asia Pacific University')
  await insertProfile(portal, elsewhere, 'Some Old College')
  await applySchema(db, 'teams.sql')
  await applySchema(db, 'institutions.sql')

  await t.test(
    'the host institution resolves to the seeded spelling',
    async () => {
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [apu],
        ),
        canonicalApu,
      )
    },
  )

  await t.test(
    'an unlisted historical value becomes its own entry',
    async () => {
      assert.equal(
        await portal.scalar(
          'select university as value from public.portal_profiles where user_id = $1',
          [elsewhere],
        ),
        'Some Old College',
      )
      assert.ok((await catalogue(portal)).includes('Some Old College'))
    },
  )
})
