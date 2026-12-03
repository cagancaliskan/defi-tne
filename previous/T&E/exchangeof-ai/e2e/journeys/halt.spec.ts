/* Halt… — the one place a halt is called (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §3.5, §5.6,
   §9.4, W5-4, W5-5; BUILD-SPEC-W3-7 V12, §4.5).

     · head of compliance: [Halt…] in the header opens Records › Halts with the form open
       (`/compliance/records?view=halts&sheet=halt-new`, W6-R); choose "Every payout", say why,
       press Halt now, confirm — the sheet closes onto Records › Halts, the new halt is its first
       row and one status line says when it stopped;
     · pressed with nothing chosen, Halt now asks nothing and says what is missing at each field;
     · ops_admin holds one scope: no radio, one sentence says what stops (not submitted here — it
       would stop the credential reads the other journeys need);
     · an officer is never offered "One seller's payouts" (W5-5, founder question Q8's default);
     · the desk has no [Halt…] at all.
   W6-R moved the sheet onto Records › Halts, and a bookmarked `/compliance/halts?sheet=halt-new`
   lands there with it open (V12): the `RETIRED` row carries the request's query along.

   It calls a halt, so it resets the walkthrough scenario around itself, as compliance.spec.ts does,
   and the `en` and `tr` projects each start from the seed. */
import { expect, test, type Page } from '@playwright/test'

import { readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
/* The demo set's seats (Round 3 · Stage 3): the head of compliance and the finance officer are the
   gate scenario's coverage seats (db/seed/demo-set.ts COVERAGE_SEATS, SEED_SCENARIO=gate). */
const SEAT = {
  head_compliance: 'coverage-head_compliance@te-staff.example',
  ops_admin: 'staff-ops-admin@te-staff.example',
  officer_fin: 'coverage-officer_fin@te-staff.example',
  desk: 'staff-desk@te-staff.example',
} as const
const AUTH = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in' },
  tr: { email: 'E-posta', password: 'Parola', signIn: 'Giriş yap' },
} as const
const LOGIN_PATH = /\/(en|tr)\/login\/?$/

const localeOf = (projectName: string): Locale => (projectName === 'tr' ? 'tr' : 'en')
const cm = (locale: Locale, path: string) => msg(locale, 'common', path)

/** Sign in through the form and wait until the session is real (compliance.spec.ts's reason). */
async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.getByLabel(AUTH[locale].email).fill(email)
  await page.getByLabel(AUTH[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: AUTH[locale].signIn }).click()
  await page.waitForURL((url) => !LOGIN_PATH.test(url.pathname), { timeout: 30_000 })
}

/** Open the Halt… sheet the way a person does: from the header's link. */
async function openHalt(page: Page, locale: Locale, from: string): Promise<void> {
  await page.goto(`/${locale}${from}`)
  await page.locator('[data-halt-link]').click()
  await expect(page).toHaveURL(/\/compliance\/records\?view=halts&sheet=halt-new/)
  await expect(page.getByRole('dialog').locator('[data-halt-new]')).toBeVisible()
}

isolateJourney(test)

test.beforeAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 600_000))
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})
test.afterAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 600_000))
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})

test.describe('Halt…', () => {
  test('head of compliance halts every payout from the header; the list leads with it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SEAT.head_compliance)
    await openHalt(page, locale, '/compliance')
    const s = page.getByRole('dialog')

    // Six scopes, in words, none chosen (head_compliance holds every one but `all`).
    await expect(s.getByRole('radio')).toHaveCount(6)
    await expect(s.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0)

    // Pressed with nothing chosen: nothing is asked, each missing answer is said at its field.
    await s.locator('[data-halt-now]').click()
    await expect(s.getByText(cm(locale, 'staff.halt.chooseScope'))).toBeVisible()
    await expect(s.getByText(cm(locale, 'staff.halt.giveReason'))).toBeVisible()
    await expect(s.getByRole('group', { name: cm(locale, 'staff.halt.confirmTitle').replace('{scope}', cm(locale, 'staff.halt.scope.settlement_run')) })).toHaveCount(0)

    await s.getByLabel(cm(locale, 'staff.halt.scope.settlement_run'), { exact: true }).check()
    // "Every payout" may name one organisation; left alone it is all of them.
    await expect(s.locator('[data-halt-target="settlement_run"]')).toBeVisible()
    await s.getByLabel(cm(locale, 'staff.halt.why'), { exact: true }).fill('The processor sent a notice (journey).')
    await s.locator('[data-halt-now]').click()
    const confirm = s.getByRole('group', { name: cm(locale, 'staff.halt.confirmTitle').replace('{scope}', cm(locale, 'staff.halt.scope.settlement_run')) })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: cm(locale, 'staff.halt.submit'), exact: true }).click()

    // Closed onto Records › Halts: the new halt is its first row, and one line says when it stopped.
    await page.waitForURL(/\/compliance\/records\?view=halts&done=halted/, { timeout: 20_000 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('[data-records-done]')).toBeVisible()
    const halt = await readDb(
      (sql) => sql<{ id: string; scope_ref: string | null; trigger: string }[]>`
        SELECT id::text, scope_ref, trigger FROM ops.halt WHERE scope = 'settlement_run' AND restored_at IS NULL ORDER BY halted_at DESC LIMIT 1`,
    )
    expect(halt[0]?.scope_ref, 'all organisations posts no target').toBeNull()
    expect(halt[0]?.trigger).toBe('The processor sent a notice (journey).')
    await expect(page.locator('main [data-halt]').first()).toHaveAttribute('data-halt', halt[0].id)
  })

  test('a bookmarked /compliance/halts?sheet=halt-new lands on Records › Halts with the form open (V12)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SEAT.head_compliance)
    await page.goto(`/${locale}/compliance/halts?sheet=halt-new`)
    await expect(page).toHaveURL(/\/compliance\/records\?(?=.*view=halts)(?=.*sheet=halt-new)/)
    await expect(page.getByRole('dialog').locator('[data-halt-new]')).toBeVisible()
  })

  test('ops_admin holds one scope: no radio, one sentence says what stops', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SEAT.ops_admin)
    await openHalt(page, locale, '/admin')
    const s = page.getByRole('dialog')
    await expect(s.getByRole('radio')).toHaveCount(0)
    await expect(s.locator('[data-halt-only="secret_reads"]')).toHaveText(cm(locale, 'staff.halt.onlySecretReads'))
  })

  test('an officer is never offered one seller’s payouts', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SEAT.officer_fin)
    await openHalt(page, locale, '/compliance')
    const s = page.getByRole('dialog')
    await expect(s.locator('[data-halt-scope="seller"]')).toHaveCount(0)
    await expect(s.locator('[data-halt-scope="settlement_run"]')).toHaveCount(1)
    // …and "Every payout" names no organisation for them: no picker is drawn.
    await s.getByLabel(cm(locale, 'staff.halt.scope.settlement_run'), { exact: true }).check()
    await expect(s.locator('[data-halt-target]')).toHaveCount(0)
  })

  test('the desk has no Halt…', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SEAT.desk)
    await page.goto(`/${locale}/desk`)
    await expect(page.locator('main')).toBeVisible()
    await expect(page.locator('[data-halt-link]')).toHaveCount(0)
  })
})
