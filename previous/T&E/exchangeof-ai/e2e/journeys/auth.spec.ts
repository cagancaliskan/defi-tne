/* The auth journey, in both locales.

   Five things, in the order a person meets them:

     1. OPEN SIGNUP LANDS IN A WAITLIST. Not an account with nothing in it — a waitlist,
        with the fifteen-business-day decision on the page (09 §6(d)).
     2. A FREE-MAIL ADDRESS IS REFUSED, with its corpus rule beside it. The refusal is the
        product working: 08 §2.1 proves the reader tier by control of a corporate domain,
        and a consumer mailbox cannot prove control of anything.
     3. THE SEEDED SESSION WORKS and the shell shows only the areas the role allows.
     4. THE SAME NUMBERS RENDER IN TURKISH. Both locales assert the SAME strings: PRD §2.11
        puts every figure through fmt-v0 in en-US regardless of the interface language, and
        a journey that asserts a translated number is a journey that would pass while the
        contract was broken.
     5. THE INDEX BARRIER REFUSES a staff seat and says which rule it is enforcing (GOV3).

   The locale under test comes from the Playwright project, so the file is written once and
   run twice. */
import { expect, test, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { auditHighWater, auditRowsAfter } from '../fixtures/db'
import { msg } from '../fixtures/messages'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
/** The demo set's seats (Round 3 · Stage 3; db/seed/demo-set.ts `WALKTHROUGH.users`). */
const U = WALKTHROUGH.users

type Locale = 'en' | 'tr'

/** A form field by its visible label, exactly. Anchored, so "Password" never matches "Show
 *  password" — and so the label is the question and NOTHING else.
 *
 *  This used to tolerate a trailing `*`: components/auth/field.tsx rendered the
 *  required-field marker inside the <label>, so the label's text was "Password*" and a plain
 *  `{ exact: true }` matched nothing. Tolerating it here hid the defect from this journey
 *  while it broke every other one — seven journeys look their password box up with
 *  `getByLabel('Password', { exact: true })` and each of them waited thirty seconds for a
 *  control that did not exist. The marker is now a sibling of the <label>, and this regex is
 *  strict again so the contract cannot drift a second time. */
function label(text: string): RegExp {
  const escaped = text.replace(/[.*+?^$()|[\]\\{}]/g, (c) => `\\${c}`)
  return new RegExp('^' + escaped + '$')
}

/** The application's own alert — a <Refusal>, a form banner — and never Next's route
 *  announcer. The App Router mounts `<div role="alert" id="__next-route-announcer__">` on
 *  every page, so a bare `getByRole('alert')` resolves to two elements and trips strict mode
 *  (and `.first()` would silently read whichever comes first in the DOM). Excluding the
 *  announcer by its id keeps the assertion about the product's banner and nothing else. */
function appAlert(page: Page) {
  return page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'))
}

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

/** The login page, in either locale — what `signIn` waits to leave. */
const LOGIN_PATH = /\/(en|tr)\/login\/?$/

/* Sign in through the form, the way a person does, and DO NOT RETURN UNTIL THE SESSION IS
   REAL.

   The wait is the whole point. `signInAction` sets Better Auth's cookie on the Server
   Action's own response, and `<RedirectOnSignIn>` (components/auth/login-form.tsx) only
   calls `router.replace()` once that response has come back. `click()` returns as soon as
   the click is dispatched, so a test that went straight from here to `page.goto(...)` was
   navigating on top of the in-flight action: the navigation aborts the action's fetch, the
   Set-Cookie is discarded, and the next page renders for a signed-OUT visitor. That is how
   eight tests in this file signed nobody in and then asserted against the shell of a
   stranger — `the seeded session` looked for an area navigation that only exists for
   somebody who is signed in.

   Waiting for the URL to leave /login proves both halves: the cookie arrived (or the action
   would have answered `sign_in_failed` and stayed put) and the client redirect has run, so
   the browser is quiet. When it does not happen, the banner the page is showing goes into
   the error — a thirty-second timeout that does not say `sign_in_locked` is a bug report
   nobody can act on. */
async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(email)
  await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill(PASSWORD)
  await page.getByRole('button', { name: locale === 'tr' ? 'Giriş yap' : 'Sign in' }).click()
  try {
    await page.waitForURL((url) => !LOGIN_PATH.test(url.pathname), { timeout: 30_000 })
  } catch (cause) {
    const banner = (await appAlert(page).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim()
    throw new Error(
      `e2e/journeys/auth: signing ${email} in never left /${locale}/login` + (banner ? ` — the page says: ${banner}` : ''),
      { cause },
    )
  }
}

test.describe('sign-in', () => {
  test('signs a seeded owner in and lands them inside the application', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`))
    // Leaving the page is the symptom; the session is the thing. Better Auth answers the
    // literal `null` when the context holds no live one, so this is the assertion the rest
    // of the file leans on every time `signIn` returns.
    const session = (await (await page.request.get('/api/auth/get-session')).text()).trim()
    expect(session === '' || session === 'null').toBe(false)
  })

  test('gives one message for a wrong password, and never says whether the account exists', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/login`)
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(U.northwindOwner)
    await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('not-the-password')
    await page.getByRole('button', { name: locale === 'tr' ? 'Giriş yap' : 'Sign in' }).click()
    const known = await appAlert(page).first().textContent()

    await page.goto(`/${locale}/login`)
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill('nobody-at-all@northwind.example')
    await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('not-the-password')
    await page.getByRole('button', { name: locale === 'tr' ? 'Giriş yap' : 'Sign in' }).click()
    const unknown = await appAlert(page).first().textContent()

    expect(unknown).toBe(known)
  })
})

/* THE SIGN-UP METER, AND WHY THIS JOURNEY BRINGS ITS OWN NETWORK (SECURITY-R1 SEC-054).

   One network gets ten sign-up attempts an hour (`sign_up_limited`, lib/actions/auth/sign-up.ts),
   counted per /24 in `ops.rate_limit_bucket` on the WALL clock — and every attempt counts, the
   refused free-mail one included, because the token is taken before the address is looked at.
   Each run of this describe spends four (two tests × two locales), all from 127.0.0.1, and nothing
   between two runs refills the bucket, so the third run inside an hour met "Too many sign-ups from
   this network" where it expected the waitlist.

   So each test signs up from a network of its own. `x-forwarded-for` is honoured exactly as the
   meter reads it in production: `clientIp` (lib/auth/client-ip.ts) takes the rightmost hop that is
   not a trusted proxy, `next start` keeps a header the client sent (`??=`), and the e2e server
   trusts no proxy. The address is drawn from 198.18.0.0/15 — RFC 2544's benchmarking range, never
   routed — with a random /24 per test, so the meter under test is the real one and the run is
   idempotent: two runs in the same minute share a /24 with odds of one in five hundred, and even
   then spend eight of its ten. */
function freshNetwork(): string {
  const third = Math.floor(Math.random() * 512)
  return `198.${18 + (third >> 8)}.${third & 255}.${1 + Math.floor(Math.random() * 254)}`
}

test.describe('open signup → waitlist (founder decision "Signup")', () => {
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': freshNetwork() })
  })

  /* "A company, or just me?" (W2-L7; DECISIONS-SPEC D9, J23). The form asks who the account is for
     first; a company ticks "I can act for this company" and picks its country (none is
     preselected); a company on a free-mail address is asked its registration number instead of
     being refused — the registry path. */
  const kindRow = (page: Page, locale: 'en' | 'tr', kind: 'company' | 'personal') =>
    page.locator(`[data-kind-option="${kind}"]`).getByRole('radio', {
      name: kind === 'company' ? (locale === 'tr' ? /Bir şirket/ : /A company/) : locale === 'tr' ? /Yalnızca ben/ : /Just me/,
    })

  test('a company on a free-mail address is asked its registration number — the registry path, never a refusal', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const stamp = Date.now().toString(36)
    await page.goto(`/${locale}/signup`)
    // "A company" is the first answer; the selected row is a fill, never an edge (J23).
    await expect(kindRow(page, locale, 'company')).toHaveAttribute('data-state', 'checked')
    await page.getByLabel(label(locale === 'tr' ? 'Adınız' : 'Your name')).fill('Ayşe Demir')
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(`ayse-${stamp}@gmail.com`)
    await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('a-long-enough-password')
    await page.getByLabel(label(locale === 'tr' ? 'Kuruluşun yasal unvanı' : 'Legal organisation name')).fill(`Demir Yazılım ${stamp}`)
    await page.getByLabel(label(locale === 'tr' ? 'Tescil ülkesi' : 'Country of registration')).selectOption('TR')
    await page.getByLabel(label(locale === 'tr' ? 'Sicil numarası' : 'Registration number')).fill(`MERSIS-${stamp}`)
    await page.getByLabel(locale === 'tr' ? 'Bu şirket adına işlem yapmaya yetkiliyim.' : 'I can act for this company.').check()
    await page.getByRole('button', { name: locale === 'tr' ? 'Erişim talep et' : 'Request access' }).click()
    await expect(page.getByRole('status')).toContainText('15')
    await expect(appAlert(page)).toHaveCount(0)
  })

  /* Where the chooser starts (landing audit #4, 17 Oct 2026). The landing's "Join as yourself" opens
     /signup?kind=personal beside a picture with "Just me" chosen, so the form opens there too;
     "Join as a company" opens ?kind=company. Any other value, or none, is the form's own first
     answer. It is only where the chooser starts: the other answer is one press away. Nothing is sent. */
  test('?kind= sets where the chooser starts: "Just me" for personal, "A company" otherwise', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/signup?kind=personal`)
    await expect(kindRow(page, locale, 'personal')).toHaveAttribute('data-state', 'checked')
    await expect(kindRow(page, locale, 'company')).toHaveAttribute('data-state', 'unchecked')
    await expect(page.locator('[data-kind-fields="personal"]')).toBeVisible()
    await expect(page.locator('[data-kind-fields="company"]')).toHaveCount(0)
    // Only the start: the other answer is one press away (retried until the form has hydrated).
    await expect(async () => {
      await page.locator('[data-kind-option="company"]').click()
      await expect(kindRow(page, locale, 'company')).toHaveAttribute('data-state', 'checked', { timeout: 1_000 })
    }).toPass()
    await expect(page.locator('[data-kind-fields="company"]')).toBeVisible()

    for (const q of ['?kind=company', '?kind=anything', '']) {
      await page.goto(`/${locale}/signup${q}`)
      await expect(kindRow(page, locale, 'company'), q || 'no kind').toHaveAttribute('data-state', 'checked')
      await expect(page.locator('[data-kind-fields="company"]'), q || 'no kind').toBeVisible()
    }
  })

  test('lands a corporate address in the waitlist with the decision clock on the page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const stamp = Date.now().toString(36)
    await page.goto(`/${locale}/signup`)
    await page.getByLabel(label(locale === 'tr' ? 'Adınız' : 'Your name')).fill('New Applicant')
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(`applicant-${stamp}@newco.example`)
    await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('a-long-enough-password')
    await page.getByLabel(label(locale === 'tr' ? 'Kuruluşun yasal unvanı' : 'Legal organisation name')).fill('Newco Systems Ltd')
    await page.getByLabel(label(locale === 'tr' ? 'Tescil ülkesi' : 'Country of registration')).selectOption('GB')
    await page.getByLabel(locale === 'tr' ? 'Bu şirket adına işlem yapmaya yetkiliyim.' : 'I can act for this company.').check()
    await page.getByRole('button', { name: locale === 'tr' ? 'Erişim talep et' : 'Request access' }).click()

    // The SLA is a number in copy and therefore comes through fmt-v0 — the same string in
    // both locales (PRD §2.11).
    await expect(page.getByRole('status')).toContainText('15')
    // SEC2-012 (hand-off H-4): sign-up signs nobody in, so the way on is Sign in, back to the
    // waitlist — never a link that assumes a session.
    const onward = page.getByRole('status').getByRole('link', { name: locale === 'tr' ? 'Giriş' : 'Sign in' })
    await expect(onward).toHaveAttribute('href', new RegExp(`/${locale}/login\\?next=`))
  })

  test('the declaration is required: unticked, the form says so at the box and files nothing', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const stamp = Date.now().toString(36)
    await page.goto(`/${locale}/signup`)
    await page.getByLabel(label(locale === 'tr' ? 'Adınız' : 'Your name')).fill('New Applicant')
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(`unticked-${stamp}@newco.example`)
    await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('a-long-enough-password')
    await page.getByLabel(label(locale === 'tr' ? 'Kuruluşun yasal unvanı' : 'Legal organisation name')).fill('Newco Systems Ltd')
    await page.getByLabel(label(locale === 'tr' ? 'Tescil ülkesi' : 'Country of registration')).selectOption('GB')
    await page.getByRole('button', { name: locale === 'tr' ? 'Erişim talep et' : 'Request access' }).click()
    await expect(page.locator('[data-declaration="actsForCompany"] [role="alert"]')).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
  })

  /* SECURITY-R2 SEC2-012: the headers say no more than the body. A new address used to get a
     session cookie (Better Auth signed it in) and an existing one did not, so the response
     answered "does this address have an account?". `autoSignIn: false` and the server-side
     pre-check: neither answer sets a session cookie, and both land on the same status. */
  test('sign-up sets no session cookie, for a new address or one that already has an account', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const stamp = Date.now().toString(36)
    for (const email of [`no-cookie-${stamp}@newco.example`, 'rosalind.beck@cartwright.example']) {
      await page.goto(`/${locale}/signup`)
      await page.getByLabel(label(locale === 'tr' ? 'Adınız' : 'Your name')).fill('New Applicant')
      await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill(email)
      await page.getByLabel(label(locale === 'tr' ? 'Parola' : 'Password')).fill('a-long-enough-password')
      await page.getByLabel(label(locale === 'tr' ? 'Kuruluşun yasal unvanı' : 'Legal organisation name')).fill('Newco Systems Ltd')
      await page.getByLabel(label(locale === 'tr' ? 'Tescil ülkesi' : 'Country of registration')).selectOption('GB')
      await page.getByLabel(locale === 'tr' ? 'Bu şirket adına işlem yapmaya yetkiliyim.' : 'I can act for this company.').check()
      const answer = page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined)
      await page.getByRole('button', { name: locale === 'tr' ? 'Erişim talep et' : 'Request access' }).click()
      const headers = await (await answer).allHeaders()
      expect(headers['set-cookie'] ?? '', email).not.toMatch(/session_token/i)
      await expect(page.getByRole('status')).toContainText('15')
      expect((await page.context().cookies()).some((c) => /session_token/i.test(c.name)), email).toBe(false)
    }
  })
})

/* ONE PHONE SCREEN (Round 4 · Part 1, D3; founder, 11 Oct 2026). At 390×760 the sign-up — header,
   the question, every field, the tick, Request access and the footer — fits without scrolling, for
   each shape the form takes before it is sent: a company on its own domain, a company on a free-mail
   address (Registration number and the one-line note appear), and a person. CSS only
   (components/auth/{auth-card,signup-form,field}.tsx, `max-md:`); a refused press may scroll. */
test.describe('the phone sign-up fits one screen (D3)', () => {
  test.use({ viewport: { width: 390, height: 760 } })

  const fits = async (page: Page, shape: string) => {
    const m = await page.evaluate(() => {
      const submit = document.querySelector('form button[type="submit"]')
      return {
        scrollHeight: document.scrollingElement?.scrollHeight ?? 0,
        innerHeight: window.innerHeight,
        submitBottom: submit ? submit.getBoundingClientRect().bottom : Infinity,
      }
    })
    expect(m.scrollHeight, `${shape}: the page scrolls (${m.scrollHeight} > ${m.innerHeight})`).toBeLessThanOrEqual(m.innerHeight + 1)
    expect(m.submitBottom, `${shape}: Request access is below the screen`).toBeLessThanOrEqual(m.innerHeight)
  }

  test('a company, a company on a free-mail address, and a person — each on one 390×760 screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/signup`)
    await expect(page.locator('[data-kind-option="company"] [role="radio"]')).toHaveAttribute('data-state', 'checked')
    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill('applicant@newco.example')
    await fits(page, 'company')

    await page.getByLabel(label(locale === 'tr' ? 'E-posta' : 'Email')).fill('applicant@gmail.com')
    await expect(page.getByLabel(label(locale === 'tr' ? 'Sicil numarası' : 'Registration number'))).toBeVisible()
    await expect(page.locator('[data-free-mail-note]')).toHaveText(msg(locale, 'auth', 'signup.freeMailNote'))
    await fits(page, 'company on a free-mail address')

    await page.locator('[data-kind-option="personal"]').click()
    await expect(page.locator('[data-kind-fields="personal"]')).toBeVisible()
    await fits(page, 'a person')
  })
})

test.describe('the waitlist page', () => {
  /* TIPPING OFF (G3, Wave 0, 24 Sep 2026). This test used to assert that `OFAC` was VISIBLE:
     the page showed the applicant the entity sanctions screen — its result, when it ran and
     every list screened — and a possible match read "with compliance, stops here until it is
     resolved". Telling an applicant a screen's result is tipping off, so the assertion is
     inverted: the decision says "Under review" and nothing about any screen reaches the page.
     The seeded Cartwright screen is still in `compliance.sanctions_screen` (db/seed/auth.ts);
     compliance reads it at /compliance/waitlist. The static half is
     tests/perimeter/tipping-off.test.ts. */
  test('shows the domain challenge and the decision clock, and nothing about the entity screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, 'rosalind.beck@cartwright.example')
    await page.goto(`/${locale}/waitlist`)
    await expect(page.getByText('_exchangeofai.cartwright.example')).toBeVisible()
    await expect(page.getByText('exchangeofai-domain-proof=')).toBeVisible()
    await expect(page.getByText(locale === 'tr' ? 'İncelemede' : 'Under review').first()).toBeVisible()
    // No list code, no result word and no heading for a screen — anywhere in the document,
    // `title` attributes included, since a chip carries its code there.
    // Case-sensitive and whole-word: a string would match "bis" inside any word, either locale.
    for (const code of [/\bOFAC\b/, /\bTR_6415\b/, /\bTR_7262\b/, /\bBIS\b/]) await expect(page.getByText(code)).toHaveCount(0)
    await expect(page.getByText(locale === 'tr' ? 'Kuruluş taraması' : 'Entity screening')).toHaveCount(0)
    await expect(page.getByText(locale === 'tr' ? 'Eşleşme yok' : 'No match')).toHaveCount(0)
    const html = await page.content()
    expect(html).not.toMatch(/OFAC|data-code="(clear|hit|near_miss|queued)"/)
  })
})

test.describe('the seeded session', () => {
  /* ONE CUSTOMER MENU (W2 F2, lib/nav/customer.ts): the navigation named `common.shell.menu`
     holds the role's places and nothing else — no area switcher, no Register/Market split, no
     staff area — on every page, settings included. Words from messages/{en,tr}/nav.json. */
  test('shows a customer owner one menu — Home, Commitments, Market, Prices, Spend — and no area switcher', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    // W4 (B1-R): /settings/org is Settings › Company.
    await page.goto(`/${locale}/settings?section=company`)
    const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
    await expect(menu).toBeVisible()
    const names = (await menu.getByRole('link').allInnerTexts()).map((t) => t.trim())
    expect(names).toEqual(['home', 'commitments', 'market', 'prices', 'spend'].map((k) => msg(locale, 'nav', `customer.${k}`)))
    await expect(page.getByRole('navigation', { name: msg(locale, 'common', 'shell.areaSwitcher'), exact: true })).toHaveCount(0)
    for (const staff of ['index', 'compliance', 'desk'] as const) await expect(menu).not.toContainText(msg(locale, 'nav', `areas.${staff}`))
    // Nothing is lit while a settings page is open.
    await expect(menu.locator('[aria-current="page"]')).toHaveCount(0)
  })

  test('shows the Anadolu Enerji buyer Home, Market and Prices only', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.anadoluEnerjiBuyer)
    await expect(page).toHaveURL(new RegExp(`/${locale}/register/?$`))
    const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
    // Home streams behind its loading.tsx, whose skeleton draws no menu: a one-shot read right
    // after the URL settles could see none. The retrying assertion waits for the menu and still
    // demands exactly these three entries, in this order.
    await expect(menu.getByRole('link')).toHaveText(
      [msg(locale, 'nav', 'customer.home'), msg(locale, 'nav', 'customer.market'), msg(locale, 'nav', 'customer.prices')],
      { useInnerText: true },
    )
  })

  /* THE MENU PER EXPERIENCE (Round 3 · Stage 2, lib/nav/customer.ts `MENU_BY_EXPERIENCE`): a team's
     Trader reads all five places; "Just me" (Bosphorus) and a personal account (Nilay Aksoy) read
     Home · Market · Prices · Spend — their commitments are Home rows, so no Commitments entry.
     Reports is in no menu (Spend's header opens it). */
  const MENUS: [string, string, readonly string[]][] = [
    ['a team Trader', U.northwindTrader, ['home', 'commitments', 'market', 'prices', 'spend']],
    ['a one-person company', U.bosphorusOwner, ['home', 'market', 'prices', 'spend']],
    ['a personal account', U.personalOwner, ['home', 'market', 'prices', 'spend']],
  ]
  for (const [who, email, keys] of MENUS) {
    test(`shows ${who} the menu of its experience, and no Reports`, async ({ page }, testInfo) => {
      const locale = localeOf(testInfo.project.name)
      await signIn(page, locale, email)
      await page.goto(`/${locale}/settings`)
      const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
      await expect(menu.getByRole('link')).toHaveText(
        keys.map((k) => msg(locale, 'nav', `customer.${k}`)),
        { useInnerText: true },
      )
      await expect(menu.getByRole('link', { name: msg(locale, 'nav', 'customer.reports'), exact: true })).toHaveCount(0)
    })
  }

  /* W4 (B1-R; w4-settings-front.md §2.4): /settings/roles is People's "What each role can do"
     sheet — every role by its NAME and one sentence, the slug in `title`, and the verbs behind
     each role in the closed "For auditors" fold, read from the table `assert()` enforces. */
  test('renders what each role can do from the code that enforces it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    await page.goto(`/${locale}/settings/roles`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=people&sheet=roles$`))
    const sheet = page.locator('[data-settings-sheet="roles"]')
    // Round 3 · Stage 2: the role words are Seller, Buyer and Trader; the slug stays in `title`.
    for (const role of ['signing_officer', 'buyer_officer', 'trader'] as const) {
      await expect(sheet.getByText(msg(locale, 'admin', `roleName.${role}`), { exact: true }).first()).toBeVisible()
      await expect(sheet.locator(`[title="${role}"]`).first()).toBeAttached()
    }
    await expect(sheet).not.toContainText(locale === 'tr' ? /yetkilisi/i : /\bofficer\b/i)
    // The verbs are the record's own words, one step away: in the DOM, closed.
    await expect(sheet.locator('details[data-fold="codes"]')).not.toHaveAttribute('open', '')
    await expect(sheet.locator('details[data-fold="codes"]').getByText('settings.members.write').first()).toBeAttached()
  })
})

/* W4 (B1-R): the onboarding steps are Settings sheets and sections. What the old steps proved
   that still stands is proved here, on the new homes; the retired paths answer 308 there
   (redirects.spec.ts). */
test.describe('setup in Settings', () => {
  test('/onboarding/kyb lands on the verify sheet over Company', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    await page.goto(`/${locale}/onboarding/kyb`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=company&sheet=verify$`))
    await expect(page.locator('[data-verify-sheet="company"]')).toBeVisible()
  })

  test('states the 24-hour hold where a payout destination is added or changed', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    await page.goto(`/${locale}/onboarding/payout`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=payments$`))
    await page.goto(`/${locale}/settings?section=payments&sheet=payout`)
    // Round 4 · Part 1 (S22): the sentences that explain sit under the "What happens next" fold —
    // closed, in the page and the accessibility tree — so the first screen is the account and the
    // fields; the statement is read by opening the fold (orchestrator decision, 12 Oct 2026).
    const sheet = page.locator('[data-settings-sheet="payout"]')
    await expect(sheet.locator('[data-fold="what-happens"]').getByText('24').first()).toBeAttached()
    await sheet.locator('[data-fold="what-happens"] > summary').click()
    await expect(sheet.getByText('24').first()).toBeVisible()
  })

  test('Agreements lists every text, and one opens as its legal act', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.northwindOwner)
    await page.goto(`/${locale}/onboarding/acknowledgements`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=agreements$`))
    await page.goto(`/${locale}/settings?section=agreements&sheet=read&id=telemetry_licence`)
    const sheet = page.locator('[data-settings-sheet="read"][data-text="telemetry_licence"]')
    await expect(sheet).toBeVisible()
  })
})

test.describe('the information barrier (GOV3)', () => {
  // The Index route group's root layout is P2's and refuses a staff seat; the pages inside
  // it are P5-F's. Until one exists there is no route for the layout to guard, so this
  // asserts the refusal as soon as the first index page lands.
  test('refuses a desk seat at the index area and names the rule', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, U.desk)
    const response = await page.goto(`/${locale}/index`)
    test.skip(response?.status() === 404, 'P5-F has not added a page inside the (index) route group yet')

    await expect(appAlert(page)).toContainText('barrier_crossing')
    // The citation moved to the title; see the free-mail test above for why.
    await expect(appAlert(page).locator('[title]').first()).toHaveAttribute('title', /GOV3/)
  })
})

/* WHAT A SIGNED-OUT READER IS ALWAYS TOLD (build spec §4.4, the two rows this journey owns).
   The Wave 1 quiet pass took every intro off every page; these two sentences are not intros
   and must survive it: the legal line under every auth card, and "T&E is never a party to a
   transfer" in the card's panel and on `/`. Read from the messages files, never retyped.

   26 Sep 2026 (W4-L3; w4-settings-front.md §6, §12): the card lost its split panel. "Never a
   party" is `/`'s own sentence now (`landing.never`), and the legal line is every signed-out
   page's footer — a real <footer> (contentinfo) outside <main>. /waitlist signed out sends the
   reader to sign in, so its row reads the sign-in card's footer.

   10 Oct 2026 (Round 3 · Stage 10): `/` is the landing page, and `landing.never` is the hero's own
   line — hero-05's description, under the h1 (components/landing/hero.tsx). The "What we never do"
   band below it said the same things in its own words (`landing.neverDo.*`), not this sentence; that
   section was removed on 17 Oct 2026 (landing part 4), and the hero's line carries the promise alone. */
test.describe('what the signed-out pages always say (§4.4: the legal line, never a party)', () => {
  for (const path of ['login', 'signup', 'forgot', 'waitlist'] as const) {
    test(`/${path}: the legal line in the page's footer, and no aside`, async ({ page }, testInfo) => {
      const locale = localeOf(testInfo.project.name)
      await page.goto(`/${locale}/${path}`)
      await expect(page.getByRole('contentinfo').getByText(msg(locale, 'auth', 'shared.legalLine'), { exact: true })).toBeVisible()
      await expect(page.locator('aside')).toHaveCount(0)
    })
  }

  test('/: "never a party" in the hero, and the legal line in the footer', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}`)
    const hero = page.locator('main[data-landing] section[data-landing-section="hero"]')
    await expect(hero.getByText(msg(locale, 'landing', 'never'), { exact: true })).toBeVisible()
    await expect(page.getByRole('contentinfo').getByText(msg(locale, 'auth', 'shared.legalLine'), { exact: true })).toBeVisible()
  })
})

test.describe('the customer surfaces (integrity §2.3)', () => {
  /* Onboarding and settings describe ONE customer organisation: its legal identity, its
     ultimate beneficial owners, its payout destination, its seats. A provider's consent
     authority and a desk seat each hold a session and an organisation, and that was all the
     onboarding layout asked for — so /onboarding/kyb served them the whole tier ladder and
     the submit form with their own organisation named on it, and nothing was written down.
     The route map (e2e/routes.ts) has said `allowed = CUSTOMER` since P6 wrote it.

     Both halves are asserted, because a refusal the venue cannot evidence is a refusal that,
     a year later, did not happen: the REF state carrying the reason CODE, and the
     `audit_event` row for the attempt.

     A THIRD HALF, ADDED 20 SEP 2026: the words. These tests read the reason CODE and the
     audit row and never once read the heading, so when `auth.guard.customerOnlyTitle` and
     `auth.guard.areaTitle` turned out never to have been written, this page rendered
     `<h1>auth.guard.areaTitle</h1>` — next-intl's default fallback is the key path itself —
     and 550 e2e tests passed over it in both languages. `headingsAreSentences` is the
     cheapest assertion that would have caught it. The static half is
     tests/perimeter/inv-24-message-keys.test.ts. */

  /** A heading must be a sentence. `auth.guard.areaTitle` is what a missing key renders as. */
  const headingsAreSentences = async (page: Page) => {
    const headings = await page.locator('h1').allTextContents()
    expect(headings.length, 'the refusal page has a heading at all').toBeGreaterThan(0)
    for (const h of headings) {
      expect(h.trim(), 'a heading must be a sentence, not a message key').not.toMatch(/^[a-z][\w-]*(\.[A-Za-z][\w-]*)+$/)
    }
  }
  const SEATS: [string, string][] = [
    ['a provider seat', U.azureAuthority],
    ['a desk seat', U.desk],
  ]

  for (const [what, email] of SEATS) {
    test(`refuses ${what} at settings — the verify sheet included — and records the attempt`, async ({ page }, testInfo) => {
      const locale = localeOf(testInfo.project.name)
      await signIn(page, locale, email)

      // W4 (B1-R): /onboarding/kyb is the verify sheet over Settings › Company; the old path
      // answers 308, and the refusal is met at the new address, with its row.
      const beforeVerify = await auditHighWater()
      await page.goto(`/${locale}/onboarding/kyb`)
      await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=company&sheet=verify$`))
      await expect(appAlert(page)).toContainText('permission_denied')
      // The sheet's own content is not behind the refusal, it is instead of it.
      await expect(page.locator('[data-verify-sheet]')).toHaveCount(0)
      await headingsAreSentences(page)
      expect((await auditRowsAfter('settings.access_denied', beforeVerify)).length).toBeGreaterThan(0)

      const beforeSettings = await auditHighWater()
      await page.goto(`/${locale}/settings?section=company`)
      await expect(appAlert(page)).toContainText('permission_denied')
      await headingsAreSentences(page)
      expect((await auditRowsAfter('settings.access_denied', beforeSettings)).length).toBeGreaterThan(0)
    })
  }
})

test.describe('the number contract across locales (PRD §2.11)', () => {
  test('renders the decision clock as the same string in this locale as in the other', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    /* WHERE THE CLOCK IS DRAWN NOW (W4, B1-R). /onboarding/kyb printed the decision clock on the
       page whatever the state. Its successor, the verify sheet over Settings › Company, prints it
       only once a level is submitted ("Submitted…", `onboarding.kyb.sla`), and the Company
       section only while a check is in review (`settings.verification.inReview`) — Northwind, at
       T2 with nothing pending, is neither, and the sheet is a dialog portalled outside <main>.
       The signed-in page that always states it is the waitlist page: the same AUTH_FACTS figure
       (`kyb.decision_sla_bd`), through fmt-v0, whatever the application's state. */
    await signIn(page, locale, 'rosalind.beck@cartwright.example')
    await page.goto(`/${locale}/waitlist`)
    const main = page.locator('main')
    // en-US digits in both languages: the same "15" inside each locale's own sentence.
    await expect(main).toContainText(msg(locale, 'auth', 'waitlist.sla').replace('{days}', '15'))
    const body = (await main.textContent()) ?? ''
    // …and never a localised grouping anywhere on the page (2.190,50).
    expect(body).not.toMatch(/\d\.\d{3},\d/)
  })
})
