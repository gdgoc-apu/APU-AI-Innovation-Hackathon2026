/* global localStorage, document, innerWidth */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { URL } from 'node:url'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import console from 'node:console'
const loadModule = createRequire(import.meta.url)
const { chromium } = loadModule(process.env.PLAYWRIGHT_MODULE || 'playwright')
// All Supabase requests are intercepted. This test never sends email or writes live data.
const base = process.env.PORTAL_TEST_URL || 'http://127.0.0.1:4322'
let supabaseUrl = process.env.PUBLIC_SUPABASE_URL
for (const file of ['.env', '.env.local']) {
  try {
    const match = readFileSync(file, 'utf8').match(
      /^PUBLIC_SUPABASE_URL\s*=\s*['"]?([^\s'"\r\n]+)/m,
    )
    if (match) supabaseUrl = match[1]
  } catch {
    /* An environment variable may supply the URL instead. */
  }
}
assert.ok(
  supabaseUrl,
  'Set PUBLIC_SUPABASE_URL or use the project local environment',
)
const ref = new URL(supabaseUrl).hostname.split('.')[0]
const userId = '11111111-1111-4111-8111-111111111111'
const user = {
  id: userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'participant@example.test',
  app_metadata: { provider: 'google' },
  user_metadata: { full_name: 'Test Participant' },
  created_at: new Date().toISOString(),
}
const jwt = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: userId, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`
const session = {
  access_token: jwt,
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user,
}

async function mockBackend(context, signedIn = false) {
  const state = {
    team: null,
    members: [],
    entry: null,
    emailRequests: 0,
    failEmail: false,
    organizer: false,
    settings: {
      id: true,
      submissions_open: true,
      deadline: '2099-01-01T00:00:00Z',
    },
  }
  if (signedIn)
    await context.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${ref}-auth-token`, session },
    )
  await context.route(`${new URL(supabaseUrl).origin}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const table = url.pathname.split('/').pop()
    const body = request.headers()['content-type']?.includes('application/json')
      ? request.postDataJSON()
      : null
    let result = []
    const object = request.headers().accept?.includes('vnd.pgrst.object')
    if (url.pathname.includes('/auth/')) {
      if (table === 'otp') {
        state.emailRequests++
        if (state.failEmail) {
          await route.fulfill({
            status: 429,
            contentType: 'application/json',
            body: JSON.stringify({ msg: 'Test email limit' }),
          })
          return
        }
      }
      result = table === 'user' ? user : {}
    } else if (url.pathname.startsWith('/storage/v1/'))
      result = { Key: 'pitch-decks/test.pdf' }
    else if (table === 'portal_settings') {
      if (request.method() === 'PATCH')
        state.settings = { ...state.settings, ...body }
      result = state.settings
    } else if (table === 'portal_organizers')
      result = state.organizer ? [{ user_id: userId }] : []
    else if (table === 'portal_team_members') result = state.members
    else if (table === 'portal_teams')
      result = object ? state.team : state.team ? [state.team] : []
    else if (table === 'portal_create_team' || table === 'portal_join_team') {
      state.team = {
        id: '22222222-2222-4222-8222-222222222222',
        leader_id:
          table === 'portal_create_team'
            ? userId
            : '33333333-3333-4333-8333-333333333333',
        name: body.team_name || 'Invited team',
        created_at: new Date().toISOString(),
      }
      state.members = [
        {
          team_id: state.team.id,
          user_id: userId,
          display_name: body.member_name,
          joined_at: new Date().toISOString(),
        },
      ]
      result = state.team.id
    } else if (table === 'submissions') {
      if (request.method() === 'POST')
        state.entry = {
          ...body,
          id: '44444444-4444-4444-8444-444444444444',
          deck_path: null,
          status: 'draft',
          version: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          submitted_at: null,
        }
      if (request.method() === 'PATCH')
        state.entry = {
          ...state.entry,
          ...body,
          version: state.entry.version + 1,
          submitted_at:
            body.status === 'submitted' ? new Date().toISOString() : null,
        }
      result = object ? state.entry : state.entry ? [state.entry] : []
    } else if (table === 'portal_rotate_invite')
      result = '55555555-5555-4555-8555-555555555555'
    else throw new Error(`Unexpected mocked endpoint: ${url.pathname}`)
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(result),
    })
  })
  return state
}

async function run() {
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PORTAL_TEST_BROWSER || 'chrome',
  })
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
      reducedMotion: 'reduce',
    })
    const signedOut = await mockBackend(context)
    const page = await context.newPage()
    await page.goto(`${base}/portal/`, { waitUntil: 'networkidle' })
    await page.addStyleTag({
      content: 'astro-dev-toolbar {display:none !important}',
    })
    await page
      .getByRole('heading', { name: 'Sign in or create an account' })
      .waitFor()
    await page.screenshot({
      path: 'docs/design-references/portal-flow-sign-in.png',
      fullPage: true,
    })
    await page
      .getByLabel('Your email', { exact: true })
      .fill('participant@example.test')
    signedOut.failEmail = true
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
    await page.getByRole('alert').waitFor()
    signedOut.failEmail = false
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
    await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
    assert.equal(signedOut.emailRequests, 2)
    assert.ok(
      await page.getByRole('button', { name: /Resend in/ }).isDisabled(),
    )
    await page.screenshot({
      path: 'docs/design-references/portal-flow-inbox.png',
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Use another email' }).click()
    assert.equal(
      await page.getByLabel('Your email', { exact: true }).inputValue(),
      'participant@example.test',
    )
    await page.goto(
      `${base}/portal/?error=access_denied&error_description=expired`,
      { waitUntil: 'networkidle' },
    )
    assert.match(
      await page.getByRole('alert').innerText(),
      /Sign-in could not be completed/,
    )
    assert.ok(
      await page
        .getByRole('alert')
        .getByRole('link', { name: /Ask the organisers on Discord/ })
        .isVisible(),
    )
    await context.close()

    const workspace = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
      reducedMotion: 'reduce',
    })
    const state = await mockBackend(workspace, true)
    const p = await workspace.newPage()
    await p.goto(`${base}/portal/`, { waitUntil: 'networkidle' })
    await p
      .getByRole('heading', { name: 'Let’s get your team ready' })
      .waitFor()
    assert.equal(
      await p.getByLabel('Your name', { exact: true }).inputValue(),
      'Test Participant',
    )
    await p.addStyleTag({
      content: 'astro-dev-toolbar {display:none !important}',
    })
    await p.screenshot({
      path: 'docs/design-references/portal-flow-team-setup.png',
      fullPage: true,
    })
    await p.getByLabel('Team name', { exact: true }).fill('APU Builders')
    await p.getByRole('button', { name: 'Create team & continue' }).click()
    await p.getByLabel('Project title', { exact: true }).waitFor()
    await p.getByLabel('Project title', { exact: true }).fill('Campus helper')
    await p
      .locator('header')
      .getByRole('link', { name: 'Workspace', exact: true })
      .waitFor()
    assert.equal(
      await p
        .locator('header')
        .getByRole('link', { name: 'Workspace', exact: true })
        .getAttribute('href'),
      '#portal-content',
    )
    await p.getByRole('button', { name: 'Team (1)', exact: true }).click()
    await p.getByRole('button', { name: 'Create member invite link' }).click()
    await p.getByLabel('Private team invite link').waitFor()
    await p.getByRole('button', { name: 'Project', exact: true }).click()
    assert.equal(
      await p.getByLabel('Project title', { exact: true }).inputValue(),
      'Campus helper',
    )
    await p.getByRole('button', { name: 'Review final entry' }).click()
    await p.getByRole('alert').waitFor()
    assert.match(await p.getByRole('alert').innerText(), /Choose a challenge/)
    await p.getByLabel('Challenge', { exact: true }).selectOption('human')
    await p
      .getByLabel('Project summary', { exact: true })
      .fill(
        'A campus assistant that helps students find useful services and understand events in their community.',
      )
    await p
      .getByLabel('Repository link', { exact: true })
      .fill('https://github.com/example/campus-helper')
    await p.getByRole('button', { name: 'Save draft', exact: true }).click()
    await p
      .getByText(
        'Draft saved. You can return and continue editing before the deadline.',
        { exact: true },
      )
      .waitFor()
    await p.getByLabel('Pitch deck PDF', { exact: true }).setInputFiles({
      name: 'invalid.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not a pdf'),
    })
    await p.getByRole('button', { name: 'Save draft', exact: true }).click()
    await p.getByRole('alert').waitFor()
    assert.match(
      await p.getByRole('alert').innerText(),
      /does not appear to be a PDF/,
    )
    await p.getByLabel('Pitch deck PDF', { exact: true }).setInputFiles({
      name: 'pitch-deck.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'),
    })
    await p.getByRole('button', { name: 'Save draft', exact: true }).click()
    await p.getByText('A saved PDF is attached.', { exact: false }).waitFor()
    assert.ok(state.entry.deck_path)
    await p.reload({ waitUntil: 'networkidle' })
    await p.getByRole('button', { name: 'Review final entry' }).click()
    await p.getByRole('heading', { name: 'Ready to submit?' }).waitFor()
    await p.screenshot({
      path: 'docs/design-references/portal-flow-review.png',
      fullPage: true,
    })
    await p
      .getByRole('button', { name: 'Back to editing', exact: true })
      .click()
    assert.equal(
      await p.getByLabel('Project title', { exact: true }).inputValue(),
      'Campus helper',
    )
    await p.getByRole('button', { name: 'Review final entry' }).click()
    await p.getByRole('button', { name: 'Confirm final submission' }).click()
    await p.getByText('Submitted and locked', { exact: true }).waitFor()
    assert.equal(state.entry.status, 'submitted')
    await p.getByRole('button', { name: 'Team (1)', exact: true }).click()
    await p
      .getByText('The project has been submitted. Team membership is locked.', {
        exact: true,
      })
      .waitFor()
    await p.getByRole('button', { name: 'Project', exact: true }).click()
    await p.addStyleTag({
      content: 'astro-dev-toolbar {display:none !important}',
    })
    await p.screenshot({
      path: 'docs/design-references/portal-flow-submitted.png',
      fullPage: true,
    })
    await p.getByRole('button', { name: 'Sign out', exact: true }).click()
    await p
      .getByRole('heading', { name: 'Sign in or create an account' })
      .waitFor()
    await workspace.close()

    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    await mockBackend(mobile)
    const m = await mobile.newPage()
    await m.goto(
      `${base}/portal/#invite=55555555-5555-4555-8555-555555555555`,
      { waitUntil: 'networkidle' },
    )
    await m
      .getByText(
        'Your team invite is ready. Sign in first, then confirm joining your team.',
        { exact: true },
      )
      .waitFor()
    assert.equal(
      await m.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    )
    await m.addStyleTag({
      content: 'astro-dev-toolbar {display:none !important}',
    })
    await m.screenshot({
      path: 'docs/design-references/portal-flow-mobile.png',
      fullPage: true,
    })
    const mobileSignIn = m
      .locator('header')
      .getByRole('link', { name: 'Sign in', exact: true })
    assert.ok(await mobileSignIn.isVisible())
    const menuToggle = m.getByRole('button', { name: 'Open navigation menu' })
    await menuToggle.click()
    await m
      .locator('#primary-menu')
      .getByRole('link', { name: 'Event', exact: true })
      .waitFor()
    await m.keyboard.press('Escape')
    assert.equal(await menuToggle.getAttribute('aria-expanded'), 'false')
    await menuToggle.click()
    await m.getByLabel('Your email', { exact: true }).click()
    assert.equal(await menuToggle.getAttribute('aria-expanded'), 'false')
    for (const width of [320, 768]) {
      await m.setViewportSize({ width, height: 844 })
      assert.ok(await mobileSignIn.isVisible())
      assert.equal(
        await m.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      )
      await m.screenshot({
        path: `docs/design-references/auth-header-${width}.png`,
        fullPage: true,
      })
    }
    await m.goto(base, { waitUntil: 'networkidle' })
    assert.ok(
      await m
        .locator('header')
        .getByRole('link', { name: 'Sign in', exact: true })
        .isVisible(),
    )
    await m
      .locator('header')
      .getByRole('link', { name: 'Sign in', exact: true })
      .click()
    await m
      .getByRole('heading', { name: 'Sign in or create an account' })
      .waitFor()
    await mobile.close()
    const joined = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    const joinedState = await mockBackend(joined, true)
    const j = await joined.newPage()
    await j.goto(
      `${base}/portal/#invite=55555555-5555-4555-8555-555555555555`,
      { waitUntil: 'networkidle' },
    )
    await j.getByRole('button', { name: 'Join team & continue' }).click()
    await j.getByRole('button', { name: 'Check for project updates' }).waitFor()
    assert.equal(
      await j.getByLabel('Project title', { exact: true }).count(),
      0,
    )
    await j.getByRole('button', { name: 'Team (1)', exact: true }).click()
    await j.getByRole('button', { name: 'Leave team', exact: true }).waitFor()
    assert.equal(
      await j.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    )
    await j.goto(`${base}/portal/review/`, { waitUntil: 'networkidle' })
    await j.getByRole('link', { name: 'Go to my team workspace' }).waitFor()
    joinedState.organizer = true
    await j.reload({ waitUntil: 'networkidle' })
    await j.getByRole('button', { name: 'Use published deadline' }).click()
    assert.equal(
      await j.getByLabel('Deadline (Malaysia time)').inputValue(),
      '2026-11-13T12:00',
    )
    await j.getByRole('button', { name: 'Save submission window' }).click()
    await j.getByText('Submission window updated.', { exact: true }).waitFor()
    assert.equal(
      Date.parse(joinedState.settings.deadline),
      Date.parse('2026-11-13T12:00:00+08:00'),
    )
    await joined.close()
    const publicContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    await mockBackend(publicContext)
    const publicPage = await publicContext.newPage()
    for (const route of ['event', 'community']) {
      await publicPage.goto(`${base}/${route}/`, { waitUntil: 'networkidle' })
      assert.equal(
        await publicPage.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      )
      if (route === 'event') {
        assert.ok(
          (await publicPage.locator('main').innerText()).includes(
            '2–5 members',
          ),
        )
        assert.equal(
          await publicPage
            .getByText('shows what will be confirmed before registration.')
            .count(),
          0,
        )
      } else {
        assert.equal(
          await publicPage
            .getByRole('link', { name: /Join our Discord/ })
            .count(),
          2,
        )
        assert.equal(
          await publicPage
            .getByRole('heading', { name: 'Speakers', exact: true })
            .count(),
          0,
        )
      }
      await publicPage.addStyleTag({
        content: 'astro-dev-toolbar {display:none !important}',
      })
      await publicPage.screenshot({
        path: `docs/design-references/launch-${route}-390.png`,
        fullPage: true,
      })
    }
    await publicContext.close()
    console.log(
      'PASS: inbox recovery, resend cooldown, team creation, invite generation, unsaved view switching, draft save, review/back, final submission, roster lock, sign-out, mobile invite and overflow.',
    )
  } finally {
    await browser.close()
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
