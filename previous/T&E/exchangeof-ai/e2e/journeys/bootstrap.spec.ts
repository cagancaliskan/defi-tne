/* The bootstrap doors, end to end (Round 3 · Stage 6, lane A; plan "make it real" Part 4d).

   Until Stage 6 only customers could be made in the product: a provider's portal, the regulator's
   reader, the index administrator and every instrument rule and series existed because the seed
   wrote them. Three doors now make them, each a sheet over its list, each audited:

     1. Admin › Organisations › "Create organisation" (`?sheet=new-org`, `createOrgAction`): the ops
        admin, after "Confirm it's you" (SEC-011), makes a PROVIDER organisation whose first person
        already has an account and no seat — the demo set's waitlist applicant (Rosalind Beck): she
        becomes its consent authority (`account_owner`), her waiting application is closed with the
        organisation it became, and she is told (`waitlist.approved`). Audit `admin.orgs.create`.
     2. The same door refuses a second operating organisation (`staff_org_exists`; 0004's one-row
        index) — the sheet offers no such kind, so the journey posts it the way a stale or forged
        form would, and nothing is written.
     3. Admin › Rules › "Add instrument rule" (`?sheet=new-rule`, `addInstrumentRuleAction`): a new
        azure_ptu rule in a region the market does not trade yet, in force from now. Audit
        `admin.instruments.rule_added`.
     4. Index › Series › "New series" (`?sheet=new-series`, `createSeriesAction`): a series needs an
        instrument rule in force (`no_instrument_rule` without one), then is created for the new
        rule's key. Audit `index.series.create`.

   Mutates the database (an organisation, a rule, a series), and the first person can hold one seat
   only, so it resets the gate scenario when it ends — which also puts the instrument rules back
   (tests/perimeter/journey-isolation.test.ts: a journey that writes a price mode restores it). */
import 'dotenv/config'
import { expect, test, type Browser, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { WAITLIST_APPLICANT } from '../../db/seed/demo-set'
import { routes, withQuery } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'

isolateJourney(test)
test.describe.configure({ mode: 'serial', timeout: 120_000 })
test.afterAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 900_000))
  // Hermetic: the organisation, the rule and the series go; the applicant waits again; the
  // instrument rules are the seed's (price_mode included).
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const a = (locale: Locale, key: string) => msg(locale, 'admin', key)
/** A region no seeded azure_ptu rule covers (db/seed/reference.ts trades westeurope). */
const REGION = 'swedencentral'

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
  return ctx.newPage()
}

test('the ops admin creates a provider organisation for an existing account', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const name = `Northlight AI Cloud (${locale})`
  const page = await pageAs(browser, WALKTHROUGH.users.opsAdmin)
  await page.goto(`/${locale}${withQuery(routes.admin.orgs, { sheet: 'new-org' })}`)
  await stepUp(page)
  const sheet = page.locator('[data-admin-sheet="new-org"]')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  const mark = await auditHighWater()
  await sheet.locator('select[name="orgType"]').selectOption('provider')
  await sheet.locator('#new-org-name').fill(name)
  await sheet.locator('#new-org-first').fill(WAITLIST_APPLICANT.email)
  await sheet.getByRole('button', { name: exactly(a(locale, 'orgs.create.submit')) }).click()
  await expect(sheet.locator('[role="status"]')).toBeVisible({ timeout: 20_000 })

  const made = await readDb(async (sql) => (await sql<{ id: string; org_type: string; role: string | null; closed: boolean }[]>`
    SELECT t.id::text, t.org_type::text,
           (SELECT m.role FROM auth.member m JOIN auth."user" u ON u.id = m.user_id
             WHERE m.organization_id = t.id AND lower(u.email) = lower(${WAITLIST_APPLICANT.email})) AS role,
           EXISTS (SELECT 1 FROM core.waitlist_entry w WHERE lower(w.email) = lower(${WAITLIST_APPLICANT.email})
                     AND w.created_org_id = t.id) AS closed
      FROM core.tenant t WHERE t.display_name = ${name}`)[0])
  expect(made, 'the organisation exists').toBeTruthy()
  expect(made!.org_type).toBe('provider')
  expect(made!.role, 'the first person is its consent authority').toBe('account_owner')
  expect(made!.closed, 'her waiting application is closed with the organisation it became').toBe(true)
  const told = await readDb(async (sql) => (await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM ops.outbox_message WHERE lower(to_address) = lower(${WAITLIST_APPLICANT.email}) AND template = 'waitlist.approved'`)[0]?.n ?? 0)
  expect(told, 'she is told, in her language').toBeGreaterThan(0)
  expect(await auditRowsAfter('admin.orgs.create', mark), 'audited').not.toHaveLength(0)
  await page.context().close()
})

test('a second operating organisation is refused, and nothing is written', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const operators = () => readDb(async (sql) => (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM core.tenant WHERE org_type = 'te_staff'`)[0]?.n ?? 0)
  expect(await operators(), 'one operating organisation').toBe(1)
  const page = await pageAs(browser, WALKTHROUGH.users.opsAdmin)
  await page.goto(`/${locale}${withQuery(routes.admin.orgs, { sheet: 'new-org' })}`)
  await stepUp(page)
  const sheet = page.locator('[data-admin-sheet="new-org"]')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  // The sheet offers no such kind; a stale or forged form posts it anyway.
  const kind = sheet.locator('select[name="orgType"]')
  await kind.evaluate((el) => {
    const option = document.createElement('option')
    option.value = 'te_staff'
    option.textContent = 'te_staff'
    el.appendChild(option)
  })
  await kind.selectOption('te_staff')
  await sheet.locator('#new-org-name').fill('A second operator')
  await sheet.locator('#new-org-first').fill(WALKTHROUGH.users.regulator)
  await sheet.getByRole('button', { name: exactly(a(locale, 'orgs.create.submit')) }).click()
  await expect(sheet.locator('[data-refusal-code="staff_org_exists"]')).toBeVisible({ timeout: 20_000 })
  expect(await operators(), 'still one').toBe(1)
  await page.context().close()
})

test('the ops admin adds an instrument rule, and the index administrator creates a series on it', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const admin = await pageAs(browser, WALKTHROUGH.users.opsAdmin)
  await admin.goto(`/${locale}${withQuery(routes.admin.rules, { sheet: 'new-rule' })}`)
  const rule = admin.locator('[data-admin-sheet="new-rule"]')
  await expect(rule).toBeVisible({ timeout: 20_000 })
  const mark = await auditHighWater()
  await rule.locator('select[name="provider"]').selectOption('azure_foundry')
  await rule.locator('select[name="instrument"]').selectOption('azure_ptu')
  await rule.locator('#new-rule-region').fill(REGION)
  await rule.locator('#new-rule-class').fill('D2')
  await rule.locator('select[name="priceMode"]').selectOption('posted')
  await rule.locator('#new-rule-unit').fill('PTU-month')
  await rule.locator('#new-rule-lot').fill('1')
  await rule.getByRole('button', { name: exactly(a(locale, 'rules.add.submit')) }).click()
  await expect(rule.locator('[role="status"]')).toBeVisible({ timeout: 20_000 })
  const added = await readDb(async (sql) => (await sql<{ price_mode: string; market_form: string }[]>`
    SELECT price_mode::text, market_form::text FROM market.instrument_rule
     WHERE instrument = 'azure_ptu' AND region = ${REGION} AND data_class = 'D2' AND effective_to IS NULL`))
  expect(added, 'one rule in force for the new key').toHaveLength(1)
  expect(added[0]).toEqual({ price_mode: 'posted', market_form: 'assignment' })
  expect(await auditRowsAfter('admin.instruments.rule_added', mark), 'audited').not.toHaveLength(0)
  await admin.context().close()

  const index = await pageAs(browser, WALKTHROUGH.users.indexAdmin)
  const fill = async (region: string) => {
    await index.goto(`/${locale}${withQuery(routes.index.seriesList, { sheet: 'new-series' })}`)
    const form = index.locator('form[data-index-form="new-series"]')
    await expect(form).toBeVisible({ timeout: 20_000 })
    await form.locator('[name="name"]').fill(`Azure PTU · Sweden Central · D2 · 6-12 (${locale})`)
    await form.locator('select[name="instrument"]').selectOption('azure_ptu')
    await form.locator('[name="region"]').fill(region)
    await form.locator('[name="dataClass"]').fill('D2')
    await form.locator('select[name="tenor"]').selectOption('6-12')
    await form.locator('[name="unit"]').fill('$/PTU-mo')
    await form.locator('[name="fallback"]').fill('The last published value, frozen, for every open contract.')
    await form.getByRole('button', { name: exactly(msg(locale, 'index', 'series.create.submit')) }).click()
    return form
  }
  // No rule in force for the key: refused, in words.
  const refused = await fill('nowhere-region')
  await expect(refused.locator('[data-refusal-code="no_instrument_rule"]')).toBeVisible({ timeout: 20_000 })
  // The new rule's key: created.
  const seriesMark = await auditHighWater()
  const made = await fill(REGION)
  await expect(made.locator('[data-index-ok="series_created"]')).toBeVisible({ timeout: 20_000 })
  const series = await readDb(async (sql) => sql<{ code: string; fallback: string | null }[]>`
    SELECT code, cessation_fallback AS fallback FROM index.series WHERE instrument = 'azure_ptu' AND region = ${REGION} AND data_class = 'D2' AND tenor_bucket = '6-12'`)
  expect(series, 'one series for the key').toHaveLength(1)
  expect(series[0].fallback, 'named before its first point').toBeTruthy()
  expect(await auditRowsAfter('index.series.create', seriesMark), 'audited').not.toHaveLength(0)
  await index.context().close()
})
