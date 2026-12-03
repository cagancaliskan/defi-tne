/* The admin journey, in both locales (P5I-admin-dashboards.md build item 6).

   Self-contained (signs in through the UI with seeded credentials `pnpm db:seed` prints —
   WAVE2-COMMON.md's convention while `e2e/global-setup.ts` is still P6's placeholder).

     1. staff-ops-admin signs in and lands on Admin › Health (Wave 5, W5-L4; w5-staff-lists.md
        §5.8): one list with a row only for a broken thing, the rest said once under it
        ("Everything else ran on time. Last job …"), no count box and no runs table, and
        "Run a job" asks before anything runs. A halt ops_admin may not read in full says so.
     2. Orgs: the list renders; a tenant's detail page shows tiers/members/the barrier
        CHECK's own KYB-tier column, and suspend → restore round-trips (admin.orgs.suspend/
        restore audited — the page itself is the assertion that revalidation, not just the
        write, actually happened).
     3. Flags: a toggle changes what the table shows on the next load.
     4. Jobs: a run-now button adds one row to the history without erroring.
     5. Clock: the next-fire preview lists real job kinds; advancing by one day moves
        "current time" forward by exactly that and the history table gains rows for what
        ran — the preview and the outcome agree.
     6. Mocks: the outbox section renders at least one queued message with a real subject
        and body — in `tr`, a `tr`-locale message specifically (P5I brief: "outbox shows a
        mail in tr").
     7. Regulator: a `reader` session reaches a read-only landing with zero `<form>`
        elements anywhere on it (there is nothing to mutate), and is refused, by name, on
        every /admin/* page.
     8. Impersonation (debt #38, 23 Sep 2026): Impersonate on /admin/users lands on the
        person's own landing under an inverted neutral strip that names them, spends no
        colour, keeps the market workspace fitted to one screen, stays in view under the
        header while a page scrolls, reflows on a phone, and whose own Stop button returns
        the admin to /admin.

     9. People (founder answer Q-F2, 25 Sep 2026; LP-3, lane F): /admin/users lists no one
        until support searches — the one list drawn unasked is our own seats whose trading
        prohibition is out of date, when there are any; a search by part of a name, an email
        or a company answers at most twenty rows of name, company, role, status and a masked
        email; a person's actions, and their address in full, are reached only by opening the
        row, and the address only after a reason. /admin/orgs/[id] masks its members' emails
        the same way and says whether each one's two-step sign-in is on.

   SECURITY-R1 (25 Sep 2026). Suspend, restore and impersonate each need a fresh "Confirm it's
   you" (SEC-011): refused `step_up_required` with a link to /account/confirm otherwise. The
   journeys take that detour the way a person does — `stepUp(page)` (e2e/fixtures/step-up.ts)
   from the page they are on, back to it — right before the act. Impersonation also asks WHY
   (SEC-014): the control reveals a reason field, and a start without one is refused
   `impersonation_reason_required`. And /admin/audit no longer rehashes every chain on every
   read (SEC-016): it shows the nightly `audit_verify` verdicts and checks one chain on request.

   The locale under test comes from the Playwright project (`en` / `tr`), same convention
   as e2e/journeys/desk.spec.ts.

   WAVE 6 (W6-L3, 26 Sep 2026; w6-staff-merges.md §6.8–§6.13; BUILD-SPEC-W3-7 V15, §4.5). The
   journeys walk the merged pages, which is where W6-R's RETIRED rows send the old ones:
     · Organisations is search-first and searches by POST — no organisation before a search, one
       or two letters say "too short", a search writes ONE `admin.orgs.search` row (its query as a
       keyed hash, never the text) and shows at most twenty, and no URL on the page carries the
       query. The organisation's sheet has no member table; "Find people in …" opens People
       scoped to it. People is LP-3's audited search, moved; a person's acts are in their sheet;
     · Job runs is Health's second state (`?view=jobs`); flags that only the test world reads,
       the clock and the outbox are Test tools; the audit views and the Regulator's five views
       each have a table and a CSV behind the ⋯.
   The organisation sheet is opened by the row's link, whose builder (`routes.admin.org`) W6-R
   flips from the retired /admin/orgs/[id] page to the sheet: these steps expect that flip. */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

import { routes, withQuery } from '../../lib/routes'
import { auditHighWater, auditRowsAfter } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { msg, type Locale } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const OPS_ADMIN_EMAIL = 'staff-ops-admin@te-staff.example'
/** The seeded ops_admin's name (db/seed/auth.ts): /admin/users masks every email, so a row is
 *  found by the person's name. */
const OPS_ADMIN_NAME = 'Cem Bilgin'
const REGULATOR_EMAIL = 'regulator-reader@regulator.example'
/** The demo set's buyer (db/seed/demo-set.ts: Anadolu Enerji's `buyer_officer`) — the person the
 *  impersonation test views the product as. */
const BUYER_NAME = 'Elif Şimşek'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const T = {
  en: {
    email: 'Email', password: 'Password', signIn: 'Sign in',
    admin: 'Admin', orgs: 'Organisations', flags: 'Feature flags', jobs: 'Jobs', clock: 'Clock',
    mocks: 'Mock control panel', regulator: 'Regulator',
    enable: 'Enable', disable: 'Disable', advance: 'Advance',
    outbox: 'Outbox', reset: 'Reset',
  },
  tr: {
    email: 'E-posta', password: 'Parola', signIn: 'Giriş yap',
    admin: 'Yönetim', orgs: 'Kuruluşlar', flags: 'Özellik bayrakları', jobs: 'İşler', clock: 'Saat',
    mocks: 'Sahte servis kontrol paneli', regulator: 'Düzenleyici',
    enable: 'Etkinleştir', disable: 'Devre dışı bırak', advance: 'İlerlet',
    outbox: 'Giden kutusu', reset: 'Sıfırla',
  },
} as const

/* The words that changed in the Wave 1 quiet pass (24 Sep 2026) — the refusal said "seat",
   and "restore" read "Geri al" in Turkish where the product now says "Askıyı kaldır" — are read
   from the messages files instead of being retyped, so the next rewording fails on its key. */
const A = (locale: Locale, path: string) => msg(locale, 'admin', path)

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(T[locale].email).fill(email)
  await page.getByLabel(T[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: T[locale].signIn }).click()
  // The session cookie is set by signInAction (Better Auth's nextCookies plugin); the
  // client then does router.replace + router.refresh (components/auth/login-form.tsx).
  // Without waiting for that navigation away from /login, an immediately following
  // page.goto() races the in-flight sign-in request and can abort it before the cookie
  // lands — every /admin page then correctly (and misleadingly) renders "not signed in".
  // Same convention as e2e/journeys/{exits,market-happy}.spec.ts.
  await page.waitForURL((u) => !u.pathname.endsWith('/login'))
}

/** Types `query` into the search labelled `label` and presses Enter, as support does (the Find
 *  button is `sr-only` since Round 4 · Part 1: P31/P31p — it is there to be named, not drawn). The
 *  form POSTs; the page comes back with an opaque `?s=` (or `?short=1`) — and never with the query. */
async function search(page: Page, _locale: Locale, label: string, query: string): Promise<void> {
  const field = page.getByLabel(label, { exact: true })
  await field.fill(query)
  await field.press('Enter')
  await page.waitForURL((u) => u.pathname.endsWith(routes.admin.orgs) && (u.searchParams.has('s') || u.searchParams.has('short') || query.trim() === ''))
  expect(page.url().toLowerCase(), 'no URL carries the query').not.toContain(query.trim().toLowerCase())
}

/** The sheet over the page (<RouteSheet>: a dialog). */
function sheetOf(page: Page): Locator {
  return page.getByRole('dialog')
}

/** Every address the page links, posts or sits at: none may carry `query` (V15, LP2-05). */
async function addressesCarry(page: Page, query: string): Promise<string[]> {
  const found = await page.locator('a[href], form[action]').evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? e.getAttribute('action') ?? ''))
  return [page.url(), ...found].filter((h) => h.toLowerCase().includes(query.toLowerCase()))
}

/* This file is the only journey (besides full-lifecycle.spec.ts, which resets fully around
   itself) that moves the shared business clock — the "clock: the next-fire preview…" test
   below advances it by a day via Admin › Test tools (/admin/tools, W6). Left alone, every later journey in the SAME
   single-worker run reads a clock a day past CLOCK_EPOCH, which is exactly the cross-file
   state bleed wave3-gates-and-critic.json's summary named as the cause of ~41 of that run's
   failures (e.g. compliance.spec.ts). resetClockAction (lib/actions/admin/clock.ts) deletes
   `ops.clock_override`; with no row, loadClockOverride() (lib/db/client.ts) falls back to
   `FixedClock(CLOCK_EPOCH)` because MOCK_CLOCK=1 in the journey's own env
   (playwright.config.ts) — so "Reset" puts the clock back on the walkthrough epoch, not on
   real wall time. Registered once per project (`en`, `tr` each run this file once), so it
   fires once after every test in this file, pass or fail. */
test.afterAll(async ({ browser }, testInfo) => {
  const locale = localeOf(testInfo.project.name)
  const page = await browser.newPage()
  try {
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.tools}`)
    await page.getByRole('button', { name: A(locale, 'clock.reset'), exact: true }).click()
    await expect(page.getByRole('button', { name: A(locale, 'clock.reset'), exact: true })).toBeEnabled({ timeout: 15_000 })
  } finally {
    await page.close()
  }
})

test.describe('admin', () => {
  test('staff-ops-admin lands on Health: broken things only, the rest said once, and Run a job asks first', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}/admin`)
    await expect(page.getByRole('heading', { level: 1, name: A(locale, 'health.title'), exact: true })).toBeVisible()
    const list = page.locator('[data-work-list][data-template="work-list"]')
    await expect(list).toBeVisible()
    // The rest is one muted line under the list, always.
    await expect(page.locator('[data-health-rest]')).toBeVisible()
    // No count box and no runs table on the landing: the runs are Health › Job runs (`?view=jobs`).
    await expect(page.locator('main [data-stat-tile]')).toHaveCount(0)
    await expect(page.locator('main table')).toHaveCount(0)
    // No decision from a list: a row carries links, never a form.
    await expect(list.locator('form, button[type="submit"]')).toHaveCount(0)
    // Every halt row is first and never counted; one ops_admin cannot read in full says so.
    const withheld = list.locator('[data-work-row="halt"]').filter({ hasText: A(locale, 'health.row.haltWithheld') })
    for (const row of await withheld.all()) await expect(row).not.toHaveAttribute('data-work-mine', '')

    // Run a job: choosing a job only asks; Cancel runs nothing.
    await page.getByRole('button', { name: A(locale, 'health.runJob') }).click()
    await page.locator('[data-job-kind="audit_verify"]').click()
    const question = page.locator('[data-run-job] [data-confirm]')
    await expect(question).toBeVisible()
    await expect(question).toContainText(A(locale, 'health.runJobConsequence'))
    await question.getByRole('button', { name: A(locale, 'shared.cancel'), exact: true }).click()
    await expect(page.locator('[data-run-job] [data-confirm]')).toHaveCount(0)
  })

  /* Wave 0 T3 (24 Sep 2026): every chain on an untouched seed verifies. SEC-016: the page shows
     the nightly `audit_verify` run's stored verdict, so the journey runs that job first — from
     Health › Job runs, the way an operator would — and reads the page: one sentence counts the
     chains, every chip says Verifies. "Check this chain now" (a row's ⋯) rehashes the ONE chain
     it names (`?verify=<key>`) and that row shows the fresh verdict. */
  test('audit: the nightly verdict says every chain on the seed verifies, and one chain checks on request', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.admin.root, { view: 'jobs' })}`)
    await expect(page.getByRole('heading', { level: 1, name: A(locale, 'health.jobs.title'), exact: true })).toBeVisible()
    await page.getByTestId('run-now-audit_verify').click()
    const ask = page.getByRole('group', { name: A(locale, 'health.runJobTitle').replace('{job}', A(locale, 'states.jobKind.audit_verify')) })
    await ask.getByRole('button', { name: A(locale, 'jobs.runNow'), exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: A(locale, 'shared.done') }).first()).toBeVisible({ timeout: 30_000 })

    await page.goto(`/${locale}${routes.admin.audit}`)
    await expect(page.locator('[data-audit-verdict]')).not.toHaveAttribute('data-verified-at', '')
    const verdicts = page.locator('[data-chain-verdict] [data-state-chip]')
    await expect(verdicts.first()).toBeVisible()
    await expect(page.locator('[data-chain-verdict="broken"]')).toHaveCount(0)
    await expect(page.locator('[data-chain-verdict="verified"]')).toHaveCount(await verdicts.count())
    // No number box, no chart: an examiner page keeps its zeros as rows and sentences.
    await expect(page.locator('main [data-stat-tile]')).toHaveCount(0)

    // One chain, on request, from its row's ⋯.
    const first = page.locator('tbody tr').filter({ has: page.locator('[data-chain]') }).first()
    const key = await first.locator('[data-chain]').getAttribute('data-chain')
    expect(key, 'a chain row names its key').toBeTruthy()
    await first.locator('[data-more-menu]').click()
    await page.getByTestId(`check-chain-${key}`).click()
    await expect(page).toHaveURL(new RegExp(`[?&]verify=${key}`))
    await expect(page.locator('[data-checked-now="true"]')).toHaveCount(1)
    await expect(page.locator('[data-checked-now="true"][data-chain-verdict="verified"]')).toBeVisible()

    // A key that names no chain is no answer, never an error page.
    await page.goto(`/${locale}${withQuery(routes.admin.audit, { verify: 'not-a-chain' })}`)
    await expect(page.locator('[data-checked-now="true"]')).toHaveCount(0)
    await expect(verdicts.first()).toBeVisible()

    // The other two views: a table, or the sentence that says there is nothing — never an empty box.
    for (const v of ['barrier', 'acting'] as const) {
      await page.goto(`/${locale}${withQuery(routes.admin.audit, { view: v })}`)
      await expect(page.locator(`[data-admin-audit="${v}"]`)).toBeVisible()
    }
  })

  test('test tools: a test-world flag toggles and is reflected on the next load', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.admin.tools, { open: 'mocks' })}`)
    const row = page.locator('[data-flag="csv_only"]')
    const before = await row.getAttribute('data-enabled')
    await row.getByRole('button').click()
    await expect(page.locator('[data-flag="csv_only"]')).not.toHaveAttribute('data-enabled', before ?? '', { timeout: 15_000 })
    // leave it as found — toggle back
    await page.locator('[data-flag="csv_only"]').getByRole('button').click()
    await expect(page.locator('[data-flag="csv_only"]')).toHaveAttribute('data-enabled', before ?? '', { timeout: 15_000 })
  })

  test('job runs: one row per job, and "Run now…" asks first, then runs it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    // Reached from Health's line under the list.
    await page.goto(`/${locale}${routes.admin.root}`)
    await page.locator('[data-job-runs]').click()
    await expect(page).toHaveURL(/[?&]view=jobs/)
    const table = page.locator('[data-admin-job-runs]')
    await expect(table.locator('[data-code="quote_expiry"]').first()).toBeVisible()
    // No chart and no count boxes.
    await expect(page.locator('main [data-stat-tile], main svg.recharts-surface')).toHaveCount(0)
    await page.getByTestId('run-now-quote_expiry').click()
    const ask = page.getByRole('group', { name: A(locale, 'health.runJobTitle').replace('{job}', A(locale, 'states.jobKind.quote_expiry')) })
    await expect(ask).toContainText(A(locale, 'health.runJobConsequence'))
    await ask.getByRole('button', { name: A(locale, 'jobs.runNow'), exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: A(locale, 'shared.done') }).first()).toBeVisible({ timeout: 30_000 })
  })

  test('clock: the preview names real job kinds, and advancing moves the clock', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.tools}`)
    // The clock fold is open by default; the preview lists each kind by name, the code in `data-code`.
    await expect(page.locator('[data-clock-preview] [data-code="payout_holds"]')).toBeVisible()
    const stamp = page.locator('details[data-fold="clock"] > summary time')
    const before = await stamp.textContent()
    await page.getByLabel(A(locale, 'clock.amount')).fill('1d')
    await page.getByRole('button', { name: A(locale, 'clock.advance'), exact: true }).click()
    await expect(async () => {
      await page.reload()
      expect(await page.locator('details[data-fold="clock"] > summary time').textContent()).not.toBe(before)
    }).toPass({ timeout: 15_000 })
  })

  test('test tools: the sent mail shows a real queued message', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.admin.tools, { open: 'outbox' })}`)
    await expect(page.locator('[data-tools-outbox] li').first()).toBeVisible()
  })

  /* V15 (BUILD-SPEC-W3-7 §4.5; SECURITY-R2 SEC2-015, SEC2-020; founder Q-F2). */
  test('organisations: search first, by POST — nothing before a search, too short says so, one recorded search of at most twenty, and no URL carries the query', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.orgs}`)
    await expect(page.getByRole('heading', { level: 1, name: A(locale, 'orgs.title'), exact: true })).toBeVisible()
    // No table before a search, and no organisation named anywhere on the page.
    await expect(page.locator('main table, main [data-orgs-found]')).toHaveCount(0)
    await expect(page.getByText('Northwind Systems Inc')).toHaveCount(0)
    await expect(page.getByText(A(locale, 'orgs.searchHint'))).toBeVisible()

    // One or two letters: the sentence, and still nothing.
    await search(page, locale, A(locale, 'orgs.search'), 'no')
    await expect(page).toHaveURL(/[?&]short=1/)
    await expect(page.locator('[data-search-short]')).toHaveText(A(locale, 'orgs.tooShort'))
    await expect(page.locator('[data-orgs-found]')).toHaveCount(0)

    // A search: one `admin.orgs.search` row, its query a keyed hash — never the text.
    const mark = await auditHighWater()
    await search(page, locale, A(locale, 'orgs.search'), 'North')
    const found = page.locator('[data-orgs-found]')
    await expect(found).toBeVisible()
    expect(Number(await found.getAttribute('data-orgs-found'))).toBeLessThanOrEqual(20)
    const rows = await auditRowsAfter('admin.orgs.search', mark)
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows[0]!.detail).toLowerCase()).not.toContain('north')
    expect(await addressesCarry(page, 'north'), 'no URL on the page carries the query').toEqual([])

    // The organisation's sheet: its facts, a people count, NO member table, and "Find people in …".
    await page.getByRole('link', { name: 'Northwind Systems Inc', exact: true }).click()
    const sheet = sheetOf(page)
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-sheet-nothing]')).toHaveText(A(locale, 'orgs.sheet.nothing'))
    await expect(sheet.locator('table')).toHaveCount(0)
    await expect(sheet.getByText(/@northwind\.example/)).toHaveCount(0)
    const findIn = A(locale, 'orgs.sheet.findPeople').replace('{org}', 'Northwind Systems Inc')
    await sheet.getByRole('link', { name: new RegExp(findIn) }).click()
    await expect(page).toHaveURL(/[?&]view=people/)
    await expect(page).toHaveURL(/[?&]org=[0-9a-f-]{36}/)

    // People, scoped to Northwind: the scope is the label, and every row is Northwind's.
    await search(page, locale, findIn, 'Dana')
    const people = page.locator('[data-people-found]')
    await expect(people).toBeVisible()
    await expect(page.getByRole('row', { name: /Dana Whitfield/ })).toHaveCount(1)
    expect(await addressesCarry(page, 'dana'), 'no URL on the page carries the query').toEqual([])
  })

  /* SEC-001, SEC-011. Suspending signs every Northwind seat out at once and restoring gives the
     organisation back; both are in the organisation sheet's More fold, and both ask for a fresh
     confirmation, taken on the sheet right before the act. */
  test('orgs: suspend then restore round-trips in the organisation sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.orgs}`)
    await search(page, locale, A(locale, 'orgs.search'), 'Northwind')
    await page.getByRole('link', { name: 'Northwind Systems Inc', exact: true }).click()
    const sheet = sheetOf(page)
    await expect(sheet).toBeVisible()
    await openFold(page, 'more')

    // A fresh sign-in has confirmed nothing yet: refused `step_up_required`, and its button goes to
    // "Confirm it's you" and back.
    const ask = sheet.getByRole('group', { name: A(locale, 'orgs.suspendConfirmTitle') })
    await sheet.getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true }).click()
    await ask.getByLabel(A(locale, 'orgs.suspendReason')).fill('e2e suspend')
    await ask.getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true }).click()
    const refusal = sheet.locator('[data-refusal-code="step_up_required"]')
    await expect(refusal).toBeVisible({ timeout: 15_000 })
    await expect(refusal.getByRole('link', { name: A(locale, 'shared.confirmIt') })).toHaveAttribute('href', new RegExp(`/${locale}/account/confirm\\?next=`))

    await stepUp(page)
    /* Back on the page by a full load: the sheet is drawn on the client, after hydration, and the
       tolerant `openFold` leaves a fold alone that is not there yet — so wait for the sheet's own
       More fold before opening it, as the first pass waited for the sheet. */
    await expect(sheetOf(page).locator('details[data-fold="more"]')).toHaveCount(1)
    await openFold(page, 'more')
    await sheetOf(page).getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true }).click()
    await sheetOf(page).getByRole('group', { name: A(locale, 'orgs.suspendConfirmTitle') }).getByLabel(A(locale, 'orgs.suspendReason')).fill('e2e suspend')
    await sheetOf(page).getByRole('group', { name: A(locale, 'orgs.suspendConfirmTitle') }).getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true }).click()
    await expect(sheetOf(page).getByRole('button', { name: A(locale, 'orgs.restore'), exact: true })).toBeVisible({ timeout: 15_000 })
    await sheetOf(page).getByRole('button', { name: A(locale, 'orgs.restore'), exact: true }).click()
    await expect(sheetOf(page).getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true })).toBeVisible({ timeout: 15_000 })
  })

  /* SEC-001: the operating organisation is never suspended from here, and neither is the
     administrator's own account — so neither sheet draws the act, rather than one that can only
     refuse. */
  test('orgs and people: a control that can only refuse is not drawn', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.orgs}`)
    // The operating organisation, as db/seed/tenants.ts names it.
    await search(page, locale, A(locale, 'orgs.search'), 'Token and Exchange')
    await page.getByRole('link', { name: 'Token and Exchange', exact: true }).click()
    await expect(sheetOf(page)).toBeVisible()
    await expect(sheetOf(page).locator('details[data-fold="more"]')).toHaveCount(0)
    await expect(sheetOf(page).getByRole('button', { name: A(locale, 'orgs.suspend'), exact: true })).toHaveCount(0)

    // The administrator's own person sheet: the reason step, and no act at all.
    await page.goto(`/${locale}${withQuery(routes.admin.orgs, { view: 'people' })}`)
    await search(page, locale, A(locale, 'users.find'), OPS_ADMIN_NAME)
    await page.getByRole('link', { name: OPS_ADMIN_NAME, exact: true }).first().click()
    await expect(sheetOf(page).getByRole('button', { name: A(locale, 'people.open') })).toBeVisible()
    await expect(sheetOf(page).locator('details[data-fold="more"]')).toHaveCount(0)
  })

  /* LP-3, moved (founder answer Q-F2): IT finds people by searching, never by browsing. Before a
     search the only rows are the stale-prohibition work list, if any; a too-short search runs
     nothing; a search by company answers names and companies, never an address; the address is
     shown whole only in the person's sheet, after "Why are you opening this person's details?",
     and a reload masks it again. */
  test('people: searched for by POST, masked, and one address shown with a reason', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.admin.orgs, { view: 'people' })}`)
    // Never an unfiltered list: every row before a search is on the stale-prohibition work list.
    await expect(page.locator('[data-people-found]')).toHaveCount(0)
    expect(await page.locator('main tbody tr').count()).toBe(await page.locator('[data-people-stale] tbody tr').count())
    await expect(page.getByRole('row', { name: /Dana Whitfield/ })).toHaveCount(0)
    await expect(page.getByText(/@northwind\.example/)).toHaveCount(0)

    await search(page, locale, A(locale, 'users.find'), 'no')
    await expect(page.locator('[data-search-short]')).toHaveText(A(locale, 'users.findTooShort'))
    await expect(page.getByRole('row', { name: /Dana Whitfield/ })).toHaveCount(0)

    await search(page, locale, A(locale, 'users.find'), 'Northwind')
    const found = page.locator('[data-people-found] tbody tr')
    await expect(found.first()).toBeVisible()
    expect(await found.count()).toBeLessThanOrEqual(20)
    await expect(page.getByRole('row', { name: /Dana Whitfield/ })).toHaveCount(1)
    await expect(page.getByText(/@northwind\.example/)).toHaveCount(0)

    // The person's sheet: the masked address, and the reason before the whole one.
    await page.getByRole('link', { name: 'Dana Whitfield', exact: true }).click()
    const sheet = sheetOf(page)
    await expect(sheet.locator('[data-sheet-next]')).toHaveText(A(locale, 'people.openReason'))
    await expect(sheet.locator('[data-email-masked]')).toHaveText('n•••@northwind.example')
    await sheet.getByRole('button', { name: A(locale, 'people.open'), exact: true }).click()
    const ask = sheet.getByRole('group', { name: A(locale, 'people.openReason') })
    await ask.getByRole('button', { name: A(locale, 'people.open'), exact: true }).click()
    await expect(sheet.locator('[data-refusal-code="reveal_reason_required"]')).toBeVisible({ timeout: 15_000 })
    await ask.getByLabel(A(locale, 'users.impersonateReason'), { exact: true }).fill('e2e: support ticket SUP-0002')
    await ask.getByRole('button', { name: A(locale, 'people.open'), exact: true }).click()
    await expect(sheet.locator('[data-email-revealed]')).toHaveText('northwind-owner@northwind.example', { timeout: 15_000 })
    await page.reload()
    await expect(page.locator('[data-email-revealed]')).toHaveCount(0)

    // An old LP-3 bookmark: the `q` is never read and does not stay in the address.
    await page.goto(`/${locale}${withQuery(routes.admin.orgs, { view: 'people', q: 'Dana' })}`)
    await expect(page).not.toHaveURL(/[?&]q=/)
    await expect(page.locator('[data-people-found]')).toHaveCount(0)
  })

  test('regulator: five read-only views with every zero, a CSV per view, and refused on every /admin page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, REGULATOR_EMAIL)
    await page.goto(`/${locale}/regulator`)
    await expect(page.getByRole('heading', { level: 1, name: T[locale].regulator, exact: true })).toBeVisible()
    /* `main`, not the document: <Shell> renders sign-out for every seat on every page. */
    expect(await page.locator('main form').count()).toBe(0)
    await expect(page.locator('main [data-stat-tile]')).toHaveCount(0)

    // Transfers: one row per state and per exit, zeros included.
    await page.goto(`/${locale}${withQuery(routes.regulator, { view: 'transfers' })}`)
    await expect(page.locator('main tbody tr')).toHaveCount(11)
    // The view's CSV, from the ⋯.
    await page.locator('main [data-page-actions] [data-more-menu]').click()
    await expect(page.getByTestId('regulator-csv')).toHaveAttribute('href', '/api/regulator/transfers')
    await page.keyboard.press('Escape')

    for (const v of ['participants', 'index', 'halts'] as const) {
      await page.goto(`/${locale}${withQuery(routes.regulator, { view: v })}`)
      await expect(page.locator(`[data-regulator-view="${v}"]`)).toBeVisible()
      expect(await page.locator('main form').count()).toBe(0)
    }

    for (const path of [routes.admin.root, routes.admin.orgs, routes.admin.rules, routes.admin.audit, routes.admin.tools]) {
      await page.goto(`/${locale}${path}`)
      await expect(page.getByText(A(locale, 'guard.permissionDenied'))).toBeVisible()
      expect(await page.locator('main form').count()).toBe(0)
    }
  })

  /* DEBT #38. The strip was a <p> washed with 10% --signal: amber on something that is not a
     transacted price, 1.15:1 against the page, clipped to ~530px by `p { max-width: 68ch }`,
     scrolled out of view on 93 of 126 routes, and it pushed the fitted /market workspace down
     by its own height so the document scrolled. And nothing tested impersonation at all.

     Elif Şimşek is the demo set's `buyer_officer` of Anadolu Enerji (db/seed/demo-set.ts; Round 3 ·
     Stage 3 — Ruth Adeyemi of Lakeshore went with the organisations the set dropped), whose landing
     is Home, /register (lib/auth/landing.ts: every customer seat lands on Home since W2 F2, the
     buyer officer included); the admin's own landing is /admin. The Stop button is
     always found INSIDE the strip — the account menu holds a second one when its popover is
     open. a11y.spec.ts is read-only by contract and impersonating submits a form, so the axe
     pass on the strip lives here. */
  test('impersonation: the strip names the person, spends no colour, keeps the workspace fitted, stays in view, and Stop returns the admin', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const strip = page.locator('[data-impersonating]')
    // The two verbs are read from the messages files (e2e/fixtures/messages.ts), not retyped:
    // the TR exit's wording is under review, and a renamed button should fail on its key.
    const stop = strip.getByRole('button', { name: msg(locale, 'common', 'shell.stopImpersonating') })
    await page.setViewportSize({ width: 1440, height: 810 })
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.admin.orgs, { view: 'people' })}`)
    // SEC-011: a fresh confirmation, taken from this page and back to it.
    await stepUp(page)
    // Customer people are listed only when searched for (founder answer Q-F2).
    await search(page, locale, A(locale, 'users.find'), BUYER_NAME)
    await page.getByRole('link', { name: BUYER_NAME, exact: true }).first().click()
    const sheet = sheetOf(page)
    // The person's acts are in their sheet's More fold (W6-L3). The sheet arrives by a navigation:
    // openFold is tolerant of a fold that is not there, so it must not run before the sheet has.
    await expect(sheet.locator('[data-admin-person-sheet]')).toBeVisible()
    await openFold(page, 'more')
    // SEC-014: the control asks why first — the reason field and the real submit are revealed
    // together, under a sentence saying the reason is recorded and the person is told.
    await sheet.getByRole('button', { name: A(locale, 'people.row.viewAs') }).click()
    const ask = sheet.getByRole('group', { name: A(locale, 'users.impersonateTitle') })
    await ask.getByLabel(A(locale, 'users.impersonateReason'), { exact: true }).fill('e2e: support ticket SUP-0001')
    await ask.getByRole('button', { name: A(locale, 'people.row.viewAs'), exact: true }).click()
    let stopped = false
    try {
      // 1. The person's own landing — Home — under the strip that names them.
      await expect(page).toHaveURL(new RegExp(`/${locale}${routes.register.root}(?:[/?#]|$)`), { timeout: 15_000 })
      await expect(strip).toBeVisible()
      await expect(strip.getByRole('status')).toContainText(BUYER_NAME)
      await expect(strip.locator('svg[aria-hidden="true"]').first(), 'the icon: the state is not carried by colour alone').toBeVisible()

      // 2. No hue: the ground is the page's ink and the ink is the page's ground.
      const paint = await strip.evaluate((el) => {
        const s = getComputedStyle(el)
        const b = getComputedStyle(document.body)
        return { bg: s.backgroundColor, fg: s.color, bodyBg: b.backgroundColor, bodyFg: b.color }
      })
      expect(paint.bg, 'the strip is painted with the page ink').toBe(paint.bodyFg)
      expect(paint.fg, 'its words are painted with the page ground').toBe(paint.bodyBg)

      // 3. The fitted workspace still owns exactly one screen with the strip above it.
      await page.goto(`/${locale}${withQuery(routes.market.root, { i: 'openai_gc', side: 'requests', ticket: 'request', region: 'trade' })}`)
      await expect(strip).toBeVisible()
      await expect(page.locator('[data-workspace-region]').first(), 'this is the fitted workspace').toBeVisible()
      const fit = await page.evaluate(() => ({ scrollHeight: document.documentElement.scrollHeight, vh: window.innerHeight }))
      expect(fit.scrollHeight, 'the document does not scroll while impersonating (1440×810)').toBeLessThanOrEqual(fit.vh + 1)

      // 4. Axe on the strip: contrast of the words and the button, names, roles.
      const axe = await new AxeBuilder({ page }).include('[data-impersonating]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.help}`), 'no serious or critical axe violation in the strip').toEqual([])

      // 5. It stays in view under the header on a page that scrolls.
      await page.goto(`/${locale}${routes.settings.root}`)
      await expect(strip).toBeVisible()
      await page.evaluate(() => {
        const spacer = document.createElement('div')
        spacer.setAttribute('data-test-spacer', '')
        spacer.style.height = '3000px'
        document.querySelector('main')?.appendChild(spacer)
        window.scrollTo(0, document.documentElement.scrollHeight)
      })
      await expect.poll(() => page.evaluate(() => window.scrollY), { message: 'the page is scrolled' }).toBeGreaterThan(0)
      const stuck = await page.evaluate(() => {
        const header = document.querySelector('header[data-shell-chrome]') as HTMLElement
        const s = document.querySelector('[data-impersonating]') as HTMLElement
        return { gap: Math.abs(s.getBoundingClientRect().top - header.getBoundingClientRect().bottom), scrollY: window.scrollY }
      })
      expect(stuck.scrollY, 'the page is still scrolled').toBeGreaterThan(0)
      expect(stuck.gap, 'the strip sits directly under the sticky header').toBeLessThanOrEqual(1)

      // 6. On a phone it wraps in the flow and nothing is off the right edge. Measured as
      //    viewport.spec measures it: the worse of documentElement and body (a wide child can
      //    grow body's alone), with 1px for sub-pixel rounding.
      await page.setViewportSize({ width: 390, height: 760 })
      await page.goto(`/${locale}${routes.market.root}`)
      await expect(strip).toBeVisible()
      const phone = await page.evaluate(() => ({
        scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        vw: window.innerWidth,
      }))
      expect(phone.scrollWidth, 'no sideways scroll at 390×760').toBeLessThanOrEqual(phone.vw + 1)

      // 7. Its own Stop returns the admin to the admin landing, and the strip is gone.
      await page.setViewportSize({ width: 1440, height: 810 })
      await stop.click()
      stopped = true
      await expect(page).toHaveURL(new RegExp(`/${locale}${routes.admin.root}(?:[/?#]|$)`), { timeout: 15_000 })
      await expect(page.locator('[data-impersonating]')).toHaveCount(0)
    } finally {
      // A failed assertion must not leave the ops_admin's session parked as the buyer.
      if (!stopped && (await strip.count()) > 0) await stop.click().catch(() => {})
    }
  })
})
