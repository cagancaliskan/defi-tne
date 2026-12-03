/* Reports (W3-L5, 26 Sep 2026; w3-register.md §4.7, §9.1 "reports.spec.ts"; BUILD-SPEC-W3-7 §7.1
   P16, §7.2 S10–S12). It absorbed e2e/journeys/alerts.spec.ts at B1-R (26 Sep 2026), when
   /register/alerts retired into Home rows (home.spec.ts) and this page's Alerts fold.

   What only a browser and the seed can prove (seats: the gate's, e2e/routes.ts `DEFAULT_SEATS` —
   Northwind's owner, Anadolu Enerji's Finance, the gate's Engineer):
     · Reports is in no menu (Round 3 · Stage 2): Spend's header opens it, and on it the menu
       lights Spend;
     · the page is one table of reports and weekly summaries under one sentence, with ONE header
       button — "Generate ▾" (filled) for a seat that generates, "Download ▾" (outline) for one that
       only exports, nothing for one that does neither — and the reader's own "Email me weekly";
     · Generate ▾ by seat and by gate: the three report kinds for a company owner, the two files
       for an exporter (the >2% gate's refusal left with Harbourline, Round 3 · Stage 3);
     · the generate sheet shows the signed link ONCE, and the new run is a row of the table;
     · the report sheet: its headline, what the link does now, and More › Revoke link, which asks
       first; after the revoke the chip says so and the link answers not-found;
     · the weekly summary sheet, as built and sent, with its one recommended action; and the
       retired digest URL lands on it (B1-R's RETIRED row);
     · "Email me weekly" toggles, says "Saved.", and survives a reload;
     · the closed Alerts fold carries the earlier alerts and every type's cooldown in words.

   READ AND WRITE: it generates one report and revokes it, and toggles one person's switch and
   puts it back. Strings come from messages/{en,tr} through `msg()`, never retyped. */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { DEFAULT_SEATS } from '../routes'

isolateJourney(test)

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const DESKTOP = { width: 1440, height: 810 }

const OWNER = DEFAULT_SEATS.owner as string
const FINANCE = DEFAULT_SEATS.finance as string
const ENGINEER = DEFAULT_SEATS.engineer as string

async function seat(browser: Browser, email: string): Promise<BrowserContext> {
  return browser.newContext({ storageState: await storageStateFor(email, { verify: true }), viewport: DESKTOP })
}

async function reports(page: Page, locale: Locale, path: string = routes.register.reports): Promise<void> {
  await page.goto(`/${locale}${path}`)
  await expect(page.locator('main [data-template="table"][data-reports]')).toBeVisible()
}

const R = (locale: Locale, path: string) => msg(locale, 'register', path)

test.describe('Reports', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  test('Reports is in no menu: Spend\'s header opens it, and there the menu lights Spend', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, OWNER)
    const page = await ctx.newPage()
    await page.goto(`/${locale}${routes.register.spend}`)
    const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('link', { name: msg(locale, 'nav', 'customer.reports'), exact: true })).toHaveCount(0)
    const open = page.locator('main a[data-spend-reports-link]')
    await expect(open).toHaveAttribute('href', new RegExp(`${routes.register.reports}$`))
    await open.click()
    await expect(page.locator('main [data-template="table"][data-reports]')).toBeVisible()
    await expect(menu.locator('[aria-current="page"]')).toHaveCount(1)
    await expect(menu.locator('[aria-current="page"]')).toContainText(msg(locale, 'nav', 'customer.spend'))
    await ctx.close()
  })

  test('owner: one sentence, one table, one filled button, the switch, and the closed Alerts fold', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, OWNER)
    const page = await ctx.newPage()
    await reports(page, locale)

    await expect(page.locator('main h1')).toHaveText(R(locale, 'reports.title'))
    await expect(page.locator('main [data-reports-period], main [data-generation-blocked]')).toHaveCount(1)
    // One filled button in <main>: Generate ▾. The switch is not a button that fills.
    const menu = page.locator('main [data-generate-menu]')
    await expect(menu).toHaveCount(1)
    await expect(menu).toHaveAttribute('data-variant', 'default')
    await expect(page.locator('main [data-digest-switch] [role="switch"]')).toBeVisible()

    // The table: Report · Created · (Likely unused) · Link, at most four columns, rows open sheets.
    const headers = page.locator('main table thead th')
    expect(await headers.count()).toBeLessThanOrEqual(4)
    const first = page.locator('main table tbody tr [data-row-link]').first()
    await expect(first).toHaveAttribute('href', /[?&]sheet=(report|weekly)&/)

    // Generate ▾ for a company owner: the three kinds, then the two files.
    await menu.click()
    await expect(page.locator('[data-generate-kind]')).toHaveCount(3)
    await expect(page.locator('[data-download]')).toHaveCount(2)
    await page.keyboard.press('Escape')

    // The Alerts fold is closed, and holds the earlier alerts and every type's cooldown in words.
    const fold = page.locator('main details[data-fold="alerts"]')
    await expect(fold).not.toHaveAttribute('open', '')
    await expect(fold.locator('summary')).toContainText(R(locale, 'reports.alerts.title'))
    await expect(fold.locator('[data-alert-history-part="how"] li[data-code]')).toHaveCount(8)
    await expect(fold.locator('code')).toHaveCount(0)
    await ctx.close()
  })

  test('finance downloads, the engineer has no menu', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const fin = await seat(browser, FINANCE)
    const page = await fin.newPage()
    await reports(page, locale)
    const menu = page.locator('main [data-generate-menu]')
    await expect(menu).toHaveAttribute('data-variant', 'outline')
    await expect(menu).toContainText(R(locale, 'reports.download'))
    await menu.click()
    await expect(page.locator('[data-generate-kind]')).toHaveCount(0)
    await expect(page.locator('[data-download]')).toHaveCount(2)
    await fin.close()

    const eng = await seat(browser, ENGINEER)
    const p2 = await eng.newPage()
    await reports(p2, locale)
    await expect(p2.locator('main [data-generate-menu]')).toHaveCount(0)
    await eng.close()
  })

  test('generate: the link is shown once, the run is a row; revoke asks first and the link stops', async ({ browser, request }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, OWNER)
    const page = await ctx.newPage()
    await reports(page, locale, routes.register.generate('monthly'))

    const sheet = page.locator('[data-route-sheet="generate"]')
    await expect(sheet.locator('[data-sheet-next]')).toBeVisible()
    await sheet.getByRole('button', { name: R(locale, 'reports.generateSubmit'), exact: true }).click()
    const field = sheet.locator('[data-report-url]')
    await expect(field).toBeVisible()
    const path = (await field.getAttribute('data-report-url')) ?? ''
    expect(path).toMatch(/^\/r\/[0-9a-f-]{36}\?t=/)
    expect(await field.inputValue()).toMatch(/^https?:\/\/[^/]+\/r\/[0-9a-f-]{36}\?t=/)
    await expect(sheet.locator('[data-open-report]')).toHaveAttribute('href', path)
    const reportId = /\/r\/([0-9a-f-]{36})/.exec(path)?.[1] as string
    expect((await request.get(path)).status()).toBe(200)

    // Shown once: the list and the report sheet never carry the token.
    await reports(page, locale)
    await expect(page.locator(`main [data-report-row="${reportId}"]`)).toHaveCount(1)
    expect(await page.content()).not.toContain(path.split('?t=')[1])

    await reports(page, locale, routes.register.report(reportId))
    const rs = page.locator('[data-route-sheet="report"]')
    await expect(rs.locator(`[data-report-sheet="${reportId}"][data-report-state="valid"]`)).toBeVisible()
    await expect(rs.locator('[data-sheet-nothing]')).toBeVisible()
    await expect(rs.locator('[data-open-report]')).toHaveCount(0)
    await rs.locator('details[data-fold="more"] summary').click()
    const revoke = rs.locator('[data-report-revoke]')
    await revoke.locator('button[type="button"]').click()
    await revoke.locator('button[type="submit"]').click()
    await expect(rs.locator(`[data-report-sheet="${reportId}"][data-report-state="revoked"]`)).toBeVisible()
    expect((await request.get(path)).status()).toBe(404)
    await ctx.close()
  })

  // Removed (Round 3 · Stage 3, the demo set): "the >2% tenant" read Harbourline's over-band
  // closed month, which left with its organisation (db/seed/register.ts); unit tests hold the gate.

  test('the weekly summary sheet, as built and sent; the retired digest URL lands on it', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const week = await readDb(async (sql) => {
      const [r] = await sql<{ v: string | null }[]>`
        SELECT to_char(max(w.week_start), 'YYYY-MM-DD') AS v FROM register.weekly_digest w
         WHERE w.tenant_id = ${id('tenant:northwind')}::uuid`
      return r?.v ?? null
    })
    test.skip(week === null, 'no weekly summary seeded for Northwind')
    const ctx = await seat(browser, OWNER)
    const page = await ctx.newPage()
    await reports(page, locale, routes.register.weeklySummary(week as string))
    const sheet = page.locator('[data-route-sheet="weekly"]')
    await expect(sheet.locator(`[data-weekly-sheet="${week}"]`)).toBeVisible()
    await expect(sheet).toContainText(msg(locale, 'alerts', 'digest.lede'))
    await expect(sheet.locator('[data-recommended]')).toHaveCount(1)
    await expect(sheet.locator('[data-sheet-next], [data-sheet-nothing]')).toHaveCount(1)

    // B1-R: `/register/alerts/digest/:week` → `/register/reports?sheet=weekly&week=:week` (308).
    await page.goto(`/${locale}/register/alerts/digest/${week}`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/register/reports\\?sheet=weekly&week=${week}$`))
    await expect(page.locator(`[data-route-sheet="weekly"] [data-weekly-sheet="${week}"]`)).toBeVisible()
    await ctx.close()
  })

  test('Email me weekly: the reader\'s own switch toggles, says Saved., and survives a reload', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, ENGINEER)
    const page = await ctx.newPage()
    await reports(page, locale)
    const sw = page.locator('main [data-digest-switch] [role="switch"]')
    const before = await sw.getAttribute('aria-checked')
    const after = before === 'true' ? 'false' : 'true'
    await sw.click()
    await expect(page.locator('main [data-digest-saved]')).toHaveText(R(locale, 'reports.emailSaved'))
    await page.reload()
    await expect(page.locator('main [data-digest-switch] [role="switch"]')).toHaveAttribute('aria-checked', after)
    // Put it back: the journey leaves the seed as it found it.
    await page.locator('main [data-digest-switch] [role="switch"]').click()
    await expect(page.locator('main [data-digest-saved]')).toBeVisible()
    await page.reload()
    await expect(page.locator('main [data-digest-switch] [role="switch"]')).toHaveAttribute('aria-checked', before ?? 'false')
    await ctx.close()
  })
})
