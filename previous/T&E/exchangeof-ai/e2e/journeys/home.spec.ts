/* Home — "what waits for you" (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2 and §3.10 W2-L2,
   DESIGN-DIRECTION T1 / AM-W2-2 / AM-W2-3). READ-ONLY: nothing here presses a button that writes.

   Per seat — the gate's seats (e2e/routes.ts `DEFAULT_SEATS`, Round 3 · Gate prep): the Northwind
   owner and Trader, Anadolu Enerji's Seller, Finance and Buyer, and the gate's Engineer
   (`coverage-engineer`, Northwind):
     · sign-in lands on Home, except the engineer, who lands on Spend;
     · the title is `nav.customer.home`;
     · THE COUNT: `[data-work-list] data-work-count` = the number of rows that are the reader's
       = the bell's `data-count` (R14);
     · one button per row (an alert group two: its link is the title, R13); at most one filled
       button in <main>, and "Got it" is never it; no table, no chart, at most one figure;
     · the owner's alert rows are open groups of the database, and the data-sources group is
       not one when the stale-sources row stands for it; finance has the accounting-review row
       exactly when an accounting check waits;
     · the engineer's Home is the one heading row, "Nothing needs you.", with one button.
   Then the fold at 1440×810 and 390×760, rail open and collapsed, the bottom bar (the customer
   menu, ≤ 5 places, one current), and axe on Home, a commitment page (the back link) and the
   open bell.

   Strings are read from messages/{en,tr} through `msg()`, never retyped. */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { routes } from '../../lib/routes'
import { baseURL, storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { DEFAULT_SEATS } from '../routes'

isolateJourney(test)

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const DESKTOP = { width: 1440, height: 810 }
const PHONE = { width: 390, height: 760 }

const SEATS = {
  owner: DEFAULT_SEATS.owner as string,
  trader: DEFAULT_SEATS.trader as string,
  signing: DEFAULT_SEATS.signing_officer as string,
  finance: DEFAULT_SEATS.finance as string,
  engineer: DEFAULT_SEATS.engineer as string,
  buyer: DEFAULT_SEATS.buyer_officer as string,
}

async function seat(browser: Browser, email: string, viewport = DESKTOP, railOpen = true): Promise<BrowserContext> {
  const ctx = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }), viewport })
  if (!railOpen) await ctx.addCookies([{ name: 'sidebar_state', value: 'false', url: baseURL() }])
  return ctx
}

async function home(page: Page, locale: Locale): Promise<void> {
  const res = await page.goto(`/${locale}${routes.register.root}`)
  expect(res?.status(), 'Home answers 200').toBe(200)
  await expect(page.locator('[data-work-list]')).toBeVisible()
  // The bell streams in its own Suspense boundary; its count is what this spec compares.
  await expect(page.locator('[data-inbox-trigger]')).toBeVisible()
}

async function counts(page: Page): Promise<{ list: number; mine: number; bell: number }> {
  const list = Number(await page.locator('[data-work-list]').getAttribute('data-work-count'))
  const mine = await page.locator('[data-work-list] [data-work-row][data-work-mine]').count()
  const bell = Number(await page.locator('[data-inbox-trigger]').getAttribute('data-count'))
  return { list, mine, bell }
}

test.describe('Home, per seat', () => {
  test.describe.configure({ timeout: 120_000 })

  test('sign-in lands on Home — the engineer on Spend', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    for (const [email, to] of [
      [SEATS.owner, routes.register.root],
      [SEATS.trader, routes.register.root],
      [SEATS.signing, routes.register.root],
      [SEATS.finance, routes.register.root],
      [SEATS.buyer, routes.register.root],
      [SEATS.engineer, routes.register.spend],
    ] as const) {
      const ctx = await seat(browser, email)
      const page = await ctx.newPage()
      await page.goto(`/${locale}`)
      await expect(page, email).toHaveURL(new RegExp(`/${locale}${to.replace(/\//g, '\\/')}/?$`))
      await ctx.close()
    }
  })

  for (const who of ['owner', 'trader', 'signing', 'finance', 'buyer'] as const) {
    test(`${who}: one list, one count, one button a row, one filled button`, async ({ browser }, info) => {
      const locale = localeOf(info.project.name)
      const ctx = await seat(browser, SEATS[who])
      const page = await ctx.newPage()
      await home(page, locale)

      await expect(page.locator('main h1')).toHaveText(msg(locale, 'nav', 'customer.home'))
      const c = await counts(page)
      expect(c.list, 'data-work-count is the reader’s rows').toBe(c.mine)
      expect(c.bell, 'the bell counts what Home counts').toBe(c.list)

      const rows = page.locator('[data-work-list] [data-work-row]')
      const n = await rows.count()
      for (let i = 0; i < n; i++) {
        const row = rows.nth(i)
        const kind = await row.getAttribute('data-work-row')
        const buttons = await row.locator('[data-slot="button"], button').count()
        expect(buttons, `row ${i} (${kind}): its buttons`).toBeLessThanOrEqual(kind === 'alerts' ? 2 : 1)
        if (kind === 'alerts') await expect(row.locator('[data-variant="default"]'), 'Got it is never the filled button').toHaveCount(0)
      }
      expect(await page.locator('main [data-slot="button"][data-variant="default"]').count(), 'one filled button in <main> at most').toBeLessThanOrEqual(1)
      await expect(page.locator('main table')).toHaveCount(0)
      await expect(page.locator('main [role="img"]')).toHaveCount(0)
      expect(await page.locator('main [data-figure]').count()).toBeLessThanOrEqual(1)
      // A row that waits on someone else has no fill: its background is the page's.
      const other = page.locator('[data-work-others] [data-work-row]').first()
      if ((await other.count()) > 0) {
        const [bg, page_] = await Promise.all([other.evaluate((e) => getComputedStyle(e).backgroundColor), page.evaluate(() => getComputedStyle(document.body).backgroundColor)])
        expect(['rgba(0, 0, 0, 0)', 'transparent', page_]).toContain(bg)
      }
      // Adjacent rows touch: one divided list, no gap between rows.
      if (n >= 2) {
        const [a, b] = await Promise.all([rows.nth(0).boundingBox(), rows.nth(1).boundingBox()])
        if (a && b) expect(Math.round(b.y - (a.y + a.height))).toBe(0)
      }
      await ctx.close()
    })
  }

  test('owner: every alert row is an open group; the data-sources group yields to the stale-sources row', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, SEATS.owner)
    const page = await ctx.newPage()
    await home(page, locale)
    const open = await readDb((sql) => sql<{ key: string }[]>`
      SELECT DISTINCT coalesce(commitment_id::text, 'subject:' || CASE alert_type::text
               WHEN 'ingest_stale' THEN 'sources' WHEN 'price_change_detected' THEN 'prices'
               WHEN 'substitution_signal' THEN 'models' WHEN 'run_rate_break' THEN 'usage' ELSE 'commitment' END) AS key
        FROM register.alert
       WHERE tenant_id = ${id('tenant:northwind')}::uuid AND acknowledged_at IS NULL AND suppressed_reason IS NULL`)
    const keys = new Set(open.map((r) => `alerts:${r.key}`))
    const shown = await page.locator('[data-work-row="alerts"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-work-key') ?? ''))
    for (const k of shown) expect(keys, `${k} is an open group`).toContain(k)
    if ((await page.locator('[data-work-row="stale_sources"]').count()) > 0) {
      await expect(page.locator('[data-work-key="alerts:subject:sources"]')).toHaveCount(0)
    }
    await ctx.close()
  })

  test('finance: the accounting-review row exactly when an accounting check waits', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    // The finance seat's own organisation: a demo address's domain is its organisation's key
    // (db/seed/demo-set.ts `addressFor`) — Anadolu Enerji's Finance since the demo set.
    const financeTenant = id(`tenant:${SEATS.finance.split('@')[1].replace(/\.example$/, '')}`)
    const [{ n }] = await readDb((sql) => sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM (
        SELECT DISTINCT ON (l.commitment_id) l.reviewed_by
          FROM register.lease_assessment l
          JOIN register.commitment c ON c.id = l.commitment_id
         WHERE c.tenant_id = ${financeTenant}::uuid
         ORDER BY l.commitment_id, l.created_at DESC) latest
       WHERE latest.reviewed_by IS NULL`)
    const ctx = await seat(browser, SEATS.finance)
    const page = await ctx.newPage()
    await home(page, locale)
    await expect(page.locator('[data-work-row="lease_review"]')).toHaveCount(n > 0 ? 1 : 0)
    await ctx.close()
  })

  test('engineer: nothing needs them — the heading row and one way on', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, SEATS.engineer)
    const page = await ctx.newPage()
    await home(page, locale)
    const list = page.locator('[data-work-list][data-work-all-set]')
    await expect(list).toBeVisible()
    await expect(list.getByRole('heading', { level: 2 })).toHaveText(msg(locale, 'register', 'home.needsNone'))
    await expect(list.locator('[data-slot="button"]')).toHaveCount(1)
    await expect(list.locator('[data-work-row][data-work-mine]')).toHaveCount(0)
    await ctx.close()
  })
})

test.describe('Home, the fold and the bottom bar', () => {
  test.describe.configure({ timeout: 120_000 })

  for (const railOpen of [true, false]) {
    test(`1440×810, rail ${railOpen ? 'open' : 'collapsed'}: the list starts high and its first row and button are on the first screen`, async ({ browser }, info) => {
      const locale = localeOf(info.project.name)
      const ctx = await seat(browser, SEATS.owner, DESKTOP, railOpen)
      const page = await ctx.newPage()
      await home(page, locale)
      const list = await page.locator('[data-work-list]').boundingBox()
      expect(list?.y ?? 999, 'the list starts ≤ 200px down').toBeLessThanOrEqual(200)
      const first = page.locator('[data-work-list] [data-work-row]').first()
      if ((await first.count()) > 0) {
        const box = await first.boundingBox()
        expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(DESKTOP.height)
        const button = first.locator('[data-slot="button"]').first()
        if ((await button.count()) > 0) {
          const b = await button.boundingBox()
          expect((b?.y ?? 999) + (b?.height ?? 0)).toBeLessThanOrEqual(DESKTOP.height)
        }
        expect(box?.height ?? 0, 'a row is 58–64px').toBeGreaterThanOrEqual(58)
        expect(box?.height ?? 99).toBeLessThanOrEqual(64)
      }
      await ctx.close()
    })
  }

  test('390×760: the first row sits above the bottom bar, nothing scrolls sideways, the bar is the menu', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, SEATS.owner, PHONE)
    const page = await ctx.newPage()
    await home(page, locale)
    const bar = page.getByTestId('bottom-bar')
    await expect(bar).toBeVisible()
    await expect(bar).toHaveAttribute('aria-label', msg(locale, 'common', 'shell.bottomBar'))
    const links = bar.getByRole('link')
    expect(await links.count()).toBeLessThanOrEqual(5)
    await expect(bar.locator('[aria-current="page"]')).toHaveCount(1)
    await expect(bar.locator('[aria-current="page"]')).toContainText(msg(locale, 'nav', 'customer.home'))
    const barTop = (await bar.boundingBox())?.y ?? 0
    const first = page.locator('[data-work-list] [data-work-row]').first()
    if ((await first.count()) > 0) {
      const box = await first.boundingBox()
      expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(barTop - 34 + (box?.height ?? 0))
    }
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sideways, 'no sideways scroll').toBeLessThanOrEqual(0)

    // On the Market the bar is the same menu, with the Market current.
    await page.goto(`/${locale}${routes.market.root}`)
    await expect(bar.locator('[aria-current="page"]')).toContainText(msg(locale, 'nav', 'customer.market'))
    await ctx.close()
  })
})

test.describe('Home, accessibility', () => {
  test.describe.configure({ timeout: 120_000 })
  const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()

  for (const who of ['owner', 'trader', 'signing', 'buyer'] as const) {
    test(`axe: Home as ${who}`, async ({ browser }, info) => {
      const locale = localeOf(info.project.name)
      const ctx = await seat(browser, SEATS[who])
      const page = await ctx.newPage()
      await home(page, locale)
      expect((await axe(page)).violations).toEqual([])
      await ctx.close()
    })
  }

  test('axe: a commitment page carries the back link to Commitments', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, SEATS.owner)
    const page = await ctx.newPage()
    await page.goto(`/${locale}${routes.register.commitment(id('commitment:northwind:azure-ptu'))}`)
    const back = page.locator('[data-shell-back]')
    await expect(back).toBeVisible()
    await expect(back).toContainText(msg(locale, 'nav', 'customer.commitments'))
    expect((await axe(page)).violations).toEqual([])
    await ctx.close()
  })

  test('axe: Home with the bell open — the same rows, all outline', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, SEATS.owner)
    const page = await ctx.newPage()
    await home(page, locale)
    await page.locator('[data-inbox-trigger]').click()
    const sheet = page.locator('[data-inbox-sheet]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-slot="button"][data-variant="default"]')).toHaveCount(0)
    const c = await counts(page)
    await expect(sheet.locator('[data-work-row]')).toHaveCount(c.list)
    expect((await axe(page)).violations).toEqual([])
    await ctx.close()
  })
})
