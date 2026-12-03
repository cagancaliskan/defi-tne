/* Accessibility on the walkthrough's pages (P6 build item 6).

   1. AXE. `@axe-core/playwright` on every page the 20-minute walkthrough visits, as the seat
      that visits it, in the project's locale (`en`, `tr`; the `a11y` project runs both).
      Zero `serious` and zero `critical` violations; the rest are reported as annotations.
   2. KEYBOARD. The Sell screen's one button (Sell is one screen since Round 3 · Stage 4 — the
      three-screen stepper is gone), the command palette
      (⌘K / Ctrl+K opens it, Escape closes it and returns focus), the provenance popover
      (19 Sep 2026: Tab reaches the trigger, focus opens the panel, Tab away closes it) and
      every dialog are reachable with Tab alone.
   3. FOCUS VISIBLE. Every element Tab lands on shows a focus indicator (an outline or a ring),
      on the pages where people act: the wizard, the matching page, the clock, intake.
   4. THE BOTTOM BAR (22 Sep 2026, ui-rules §4, plan v4.1 §1.3). Below 768px the rail becomes
      a bottom bar (components/app/bottom-bar.tsx): a named nav landmark whose links are
      44×44 targets (WCAG 2.5.5; the plan sets 44 on the bar, not 2.2's 24 minimum), exactly
      one of them the current page — and axe at that width, where it is the only way round.
      On /register (the owner) and on /market (the Trader). Since Round 4 (D1, 11 Oct 2026) the
      bar is drawn only on a page one of the menu's entries owns; /settings is owned by none, so
      at 390 it draws no bar and the header's back link is the way back — checked as the owner,
      with axe.
   5. THE MARKET BY ROLE (W2-L3, 25 Sep 2026; plan v4.1 §1.1 "Keyboard", §2.4). Axe on /market
      as a buyer (a request instrument, its Ask sheet, and a posted instrument's offers), as a
      Seller, as a Trader, as an owner without a grant, on the History and Money views, and with
      a record open as a sheet. Then
      the keyboard contract, by pressing the keys: the view choice is a Tab stop and Enter
      opens it, ↓ and Enter choose a view; "Your transfers"' rows are ONE Tab stop whose ↓ ↑ Home End move
      between the rows' primary controls (APG roving tabindex) and whose Enter follows the
      link; Escape closes a sheet and focus returns to the link that opened it — or, for a
      pasted URL with no opener on the page, to the inbox bell or `#main` (WCAG 2.4.3).

   Reads only: nothing here submits a form, so it runs against the gate scenario as the global
   setup left it. The seats are the demo set's (Round 3 · Stage 3, `WALKTHROUGH.users`), plus the
   gate's `coverage-head_compliance` seat (db/seed/demo-set.ts `COVERAGE_SEATS`). */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { seedReportToken } from '../../lib/report/token'
import { routes, withQuery } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { msg } from '../fixtures/messages'
import { resolvePath } from '../fixtures/params'
import { isolateJourney } from '../fixtures/isolation'
import type { RouteSpec } from '../routes'

// Every journey starts on the walkthrough clocks and leaves them there (e2e/fixtures/isolation.ts).
isolateJourney(test)

type Locale = 'en' | 'tr'
const U = WALKTHROUGH.users
/** The gate's head-of-compliance seat (SEED_SCENARIO=gate only; db/seed/demo-set.ts). */
const HEAD_COMPLIANCE = 'coverage-head_compliance@te-staff.example'
/** A well-formed uuid that names nothing: a pasted sheet URL with no opener on any page. */
const NOBODY = '6f1d3b0e-9c2a-4e57-8b1f-0a2b3c4d5e6f'

function localesFor(project: string): Locale[] {
  return project === 'tr' ? ['tr'] : project === 'a11y' ? ['en', 'tr'] : ['en']
}

const query = (q: string) => ({ query: q })

/** `withQuery` percent-encodes a `:name` placeholder (`%3Aid`); `resolvePath` looks for it
 *  literally, so put it back (e2e/routes.ts `restorePlaceholders` does the same). */
function placeholder(path: string, name: string): string {
  return path.split(encodeURIComponent(`:${name}`)).join(`:${name}`)
}

/** The walkthrough's pages, in the order the demo opens them, with the seat that opens them. */
const PAGES: { name: string; path: string; seat: string | null; params?: RouteSpec['params']; outside?: boolean }[] = [
  // `/` signed out is the landing page (19 Sep 2026) and the first surface a stranger
  // meets — it is scanned before the sign-in form for that reason.
  { name: 'landing', path: '/', seat: null },
  { name: 'login', path: '/login', seat: null },
  { name: 'register overview', path: '/register', seat: U.northwindOwner },
  // W3 (B1-R): the timeline is Commitments; verify mode and Spend join the scan.
  { name: 'commitments', path: routes.register.commitments, seat: U.northwindOwner },
  { name: 'verify mode', path: routes.register.verifyMode(id('commitment:northwind:openai-prepaid')), seat: U.northwindTrader },
  { name: 'spend', path: routes.register.spend, seat: U.northwindOwner },
  { name: 'reports', path: routes.register.reports, seat: U.northwindOwner },
  { name: 'report link', path: `/r/${id(WALKTHROUGH.rows.reportLatest)}?t=${seedReportToken(id(WALKTHROUGH.rows.reportLatest))}`, seat: null, outside: true },
  // W4 (B1-R): connecting a source is Settings › Connections' connect sheet; Settings is scanned.
  { name: 'connect a source', path: withQuery(routes.settings.section('connections'), { sheet: 'connect', provider: 'anthropic' }), seat: U.northwindOwner },
  { name: 'settings', path: routes.settings.section('company'), seat: U.northwindOwner },
  { name: 'sell (one screen)', path: '/market/transfers/new', seat: U.northwindTrader },
  /* Wave 5 (W5 closing gate): matching is the desk transfer sheet at its match step, and the
     consent letter is sent from Today (their old paths answer 308 there, lib/routes.ts RETIRED). */
  { name: 'matching', path: withQuery(routes.desk.transfer(id('listing:northwind:azure-ptu')), { step: 'match' }), seat: U.desk },
  { name: 'desk today', path: routes.desk.root, seat: U.desk },
  /* M3 (23 Sep 2026): the buyer's matches are "Your transfers" on the Market and the sealed
     RFQ is the request sheet over it (their old paths answer 308 there, lib/routes.ts
     RETIRED). The sealed RFQ is scanned once, here, in the walkthrough's order. */
  { name: 'buyer matches', path: routes.market.root, seat: U.anadoluEnerjiBuyer },
  // Removed (Round 3 · Stage 3, the demo set): "sealed RFQ" opened Lakeshore's seeded open request;
  // the demo set seeds none (rfq.spec.ts opens one live).
  /* The Buy sheet (Round 3 · Stage 5): one sheet over the Market, on Northwind's posted offer. */
  { name: 'buy sheet', path: routes.market.buy(id('listing:northwind:azure-ptu')), seat: U.anadoluEnerjiBuyer },
  { name: 'provider inbox', path: '/provider', seat: U.azureAuthority },
  // Wave 5: the consent and the delivery are the provider request sheet (id = request or slice).
  // The demo set's request waiting for Azure: Northwind's transfer (`listing:provider:northwind-pending`).
  { name: 'provider consent', path: placeholder(routes.provider.sheet('request', ':id'), 'id'), seat: U.azureAuthority, params: { id: query(`SELECT c.id::text AS v FROM market.consent_request c WHERE c.listing_id = '{${WALKTHROUGH.rows.azureInboxListing}}'::uuid LIMIT 1`) } },
  // W6-R: the clock is Admin › Test tools (/admin/clock answers 308 there).
  { name: 'clock', path: routes.admin.tools, seat: U.opsAdmin },
  /* The engineer's side of the same request (the demo set seeds no consented slice — the
     `transfers:hold` exhibit left with its organisations, Round 3 · Stage 3 — so the sheet is read
     at its consent step; full-lifecycle.spec.ts walks the delivery live). */
  { name: 'provider request (engineer)', path: placeholder(routes.provider.sheet('request', ':id'), 'id'), seat: U.azureEngineer, params: { id: query(`SELECT s.id::text AS v FROM market.slice s WHERE s.listing_id = '{${WALKTHROUGH.rows.azureInboxListing}}'::uuid LIMIT 1`) } },
  /* W2-L3: the settlements, the fee invoices and the ledger lines are ONE Money view (R20).
     Northwind's Trader, and Anadolu Enerji's Seller — the TRY book (its table or its one
     sentence: the demo set seeds no settled transfer). */
  { name: 'money', path: routes.market.view('money'), seat: U.northwindTrader },
  { name: 'money (TRY)', path: routes.market.view('money'), seat: U.anadoluEnerjiSigning },
  { name: 'history', path: routes.market.view('history'), seat: U.northwindTrader },
  /* W6-R (A6 §9.2): the queue and record pages are To do items, Transfers, Inputs and Governance
     now (their old paths answer 308 there), and every W6 page and record sheet is scanned. */
  { name: 'compliance to do', path: routes.compliance.root, seat: U.compliance },
  { name: 'transfers (precheck)', path: routes.desk.transfers, seat: U.compliance },
  { name: 'inputs', path: routes.index.inputs, seat: U.indexAdmin },
  { name: 'series A', path: `/index/series/${id(WALKTHROUGH.seriesA.key)}`, seat: U.indexAdmin },
  { name: 'public series', path: `/series/${id('index:series:B')}`, seat: null },
  { name: 'governance', path: routes.index.governance, seat: U.oversight },
  { name: 'regulator', path: '/regulator', seat: U.regulator },
  { name: 'desk deals', path: routes.desk.deals, seat: U.desk },
  { name: 'a deal', path: routes.desk.deal(id('deal:northwind:anthropic-minimum')), seat: U.deskLead },
  { name: 'providers', path: routes.desk.providers, seat: U.deskLead },
  { name: 'a provider', path: routes.desk.provider('azure_foundry'), seat: U.deskLead },
  { name: 'rates', path: routes.desk.rates, seat: U.deskLead },
  { name: 'weekly review', path: routes.desk.reports, seat: U.deskLead },
  { name: 'members', path: routes.compliance.members, seat: HEAD_COMPLIANCE },
  // The demo set has no pending company check (Stage 3): the first check on file, pending first.
  { name: 'a member', path: placeholder(routes.compliance.member(':id'), 'id'), seat: HEAD_COMPLIANCE, params: { id: query(`SELECT k.tenant_id::text AS v FROM compliance.kyb_check k ORDER BY (k.status = 'pending') DESC, k.created_at LIMIT 1`) } },
  { name: 'records', path: routes.compliance.records, seat: HEAD_COMPLIANCE },
  { name: 'organisations', path: routes.admin.orgs, seat: U.opsAdmin },
  { name: 'admin rules', path: routes.admin.rules, seat: U.opsAdmin },
  { name: 'audit', path: routes.admin.audit, seat: U.opsAdmin },
  { name: 'series', path: routes.index.seriesList, seat: U.indexAdmin },
  { name: 'a published day', path: placeholder(placeholder(routes.index.publication(':series', ':date'), 'series'), 'date'), seat: U.indexAdmin, params: { series: { seed: 'index:series:B' }, date: query(`SELECT to_char(max(p.as_of), 'YYYY-MM-DD') AS v FROM index.series_point p WHERE p.series_id = '{index:series:B}'::uuid AND p.published_at IS NOT NULL`) } },
  { name: 'your record', path: routes.provider.record, seat: U.azureAuthority },
  /* The Market by role (W2-L3). Built with the routes' own helpers; a `:id` the builder
     percent-encoded is put back for `resolvePath`. Since Round 3 · Stage 5 azure_ptu is posted
     and openai_gc takes requests, so the buyer is scanned on both, then with its Ask sheet open;
     the Seller with "Sell capacity"; the Trader with both; the owner without a grant with its one
     "who acts" line. */
  { name: 'market (buyer, request instrument)', path: withQuery(routes.market.root, { i: 'openai_gc' }), seat: U.anadoluEnerjiBuyer },
  { name: 'market (buyer, posted instrument)', path: withQuery(routes.market.root, { i: 'azure_ptu' }), seat: U.anadoluEnerjiBuyer },
  { name: 'market (buyer, the Ask sheet)', path: routes.market.ask('openai_gc'), seat: U.anadoluEnerjiBuyer },
  { name: 'market (seller)', path: routes.market.root, seat: U.anadoluEnerjiSigning },
  { name: 'market (trader)', path: routes.market.root, seat: U.northwindTrader },
  { name: 'market (owner, no grant)', path: routes.market.root, seat: U.northwindOwner },
  { name: 'market, a transfer sheet open', path: routes.market.sheet('transfer', id('listing:northwind:azure-ptu')), seat: U.northwindTrader },
]

/** Open a page and wait until it is hydrated. A route with a loading.tsx streams its content
 *  and hydrates after `load`; a Tab or Enter pressed before hydration lands on a ghost frame
 *  or a button with no handler yet, which is the harness racing, not an a11y defect. */
async function go(page: Page, path: string) {
  const res = await page.goto(path)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  return res
}

async function contextFor(browser: import('@playwright/test').Browser, seat: string | null): Promise<BrowserContext> {
  return browser.newContext(seat ? { storageState: await storageStateFor(seat, { verify: true }) } : {})
}

async function concretePath(p: (typeof PAGES)[number], locale: Locale): Promise<string> {
  let path = p.path
  if (p.params) {
    const r = await resolvePath({ key: p.name, path, area: 'home', allowed: 'anyone', refused: [], locale: 'both', states: [], params: p.params })
    expect(r.path, `${p.name}: the seed provides :${r.missing}`).not.toBeNull()
    path = r.path!
  }
  return p.outside ? path : `/${locale}${path}`
}

/** Tab up to `max` times; the focused element after each press. */
async function tabStops(page: Page, max: number): Promise<{ tag: string; label: string; visible: boolean }[]> {
  const out: { tag: string; label: string; visible: boolean }[] = []
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    out.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return { tag: 'body', label: '', visible: true }
        const s = getComputedStyle(el)
        const ring = s.boxShadow && s.boxShadow !== 'none'
        const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0
        return { tag: el.tagName.toLowerCase(), label: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 60), visible: !!(ring || outline) }
      }),
    )
  }
  return out
}

/** Press Tab until the focused element matches `selector`; false if it never does. Used
 *  where the claim is REACHABILITY: `locator.focus()` would prove only that the element can
 *  hold focus, not that a keyboard can get to it. */
async function tabTo(page: Page, selector: string, max: number): Promise<boolean> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate((s) => !!document.activeElement?.matches(s), selector)) return true
  }
  return false
}

test.describe('a11y — axe on the walkthrough pages', () => {
  test.describe.configure({ timeout: 300_000 })

  for (const p of PAGES) {
    test(`axe: ${p.name}`, async ({ browser }, info) => {
      for (const locale of localesFor(info.project.name)) {
        if (p.outside && locale !== localesFor(info.project.name)[0]) continue
        const ctx = await contextFor(browser, p.seat)
        const page = await ctx.newPage()
        const path = await concretePath(p, locale)
        const res = await go(page, path)
        expect.soft(res?.status(), `${path} renders`).toBeLessThan(500)
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        const blocking = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        for (const v of result.violations.filter((x) => !blocking.includes(x))) {
          info.annotations.push({ type: `axe-${v.impact ?? 'minor'}`, description: `${locale} ${p.name}: ${v.id} (${v.nodes.length})` })
        }
        expect.soft(
          blocking.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`),
          `${path}: zero serious/critical axe violations`,
        ).toEqual([])
        await ctx.close()
      }
    })
  }
})

test.describe('a11y — keyboard', () => {
  test('the command palette opens with ⌘K / Ctrl+K, traps focus, and Escape closes it', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.northwindOwner)
      const page = await ctx.newPage()
      await go(page, `/${locale}/register`)
      await page.locator('main').waitFor()
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'focus stays inside the dialog').toBe(true)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await ctx.close()
    }
  })

  test('the command palette trigger is reachable by Tab and opens the dialog with Enter', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.desk)
      const page = await ctx.newPage()
      await go(page, `/${locale}/desk`)
      const trigger = msg(locale, 'common', 'shell.commandPalette')
      const stops = await tabStops(page, 25)
      const at = stops.findIndex((s) => s.tag === 'button' && s.label === trigger)
      expect(at, 'the ⌘K trigger is a Tab stop').toBeGreaterThanOrEqual(0)
      await go(page, `/${locale}/desk`)
      for (let i = 0; i <= at; i++) await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await ctx.close()
    }
  })

  /* Removed (Round 3 · Stage 4): "the listing wizard stepper is reachable by Tab" — Sell is one
     screen, with no stepper. What stands in its place is the screen's one act: Tab reaches the
     tick and "Put it on offer". */
  test('the Sell screen: Tab reaches the tick and "Put it on offer"', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.northwindTrader)
      const page = await ctx.newPage()
      await go(page, `/${locale}/market/transfers/new?commitment=${id('commitment:northwind:azure-ptu')}`)
      await expect(page.getByTestId('sell-screen-sell')).toBeVisible({ timeout: 30_000 })
      expect(await tabTo(page, '[data-testid="confirm-sell"]', 80), `${locale}: the tick is a Tab stop`).toBe(true)
      expect(await tabTo(page, '[data-testid="submit-sell"]', 20), `${locale}: "Put it on offer" is a Tab stop after it`).toBe(true)
      await ctx.close()
    }
  })

  /* THE PROVENANCE POPOVER (CLAUDE.md rule 1, 19 Sep 2026).

     Provenance stopped being printed under every number and became a popover. That is only
     an acceptable trade if the popover is as reachable as the row it replaced, and "reachable"
     for a CSS-only disclosure means precisely this: a Tab lands on the trigger, `:focus-within`
     opens the panel, and the panel was in the accessibility tree the whole time anyway.

     Axe cannot see this. It reads the tree, where the panel is always present and always
     described — which is the design, and is why axe passes both before and after the panel
     stops being openable. Only pressing the key proves it. */
  test('the provenance popover opens on Tab and its panel is in the tree while closed', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.northwindOwner)
      const page = await ctx.newPage()
      await go(page, `/${locale}/register`)
      await page.locator('main').waitFor()

      const first = page.locator('[data-provenance-trigger]').first()
      await expect(first, 'the register overview draws quiet figures').toBeAttached()
      const closedId = (await first.getAttribute('aria-describedby')) ?? ''
      expect(closedId, 'the trigger names its panel with aria-describedby').not.toBe('')
      const closed = page.locator(`[data-provenance="${closedId}"]`)
      // Closed is CLIPPED, never display:none and never visibility:hidden — a screen reader
      // keeps the provenance a sighted reader has to ask for.
      const shut = await closed.evaluate((el) => {
        const s = getComputedStyle(el)
        return { display: s.display, visibility: s.visibility, width: el.getBoundingClientRect().width }
      })
      expect(shut.display, 'closed: never display:none — that would leave the accessibility tree').not.toBe('none')
      expect(shut.visibility, 'closed: never visibility:hidden — same reason').not.toBe('hidden')
      expect(shut.width, 'closed: clipped, not drawn').toBeLessThanOrEqual(1)

      expect(await tabTo(page, '[data-provenance-trigger]', 120), 'a provenance trigger is a Tab stop').toBe(true)
      const openId = await page.evaluate(() => document.activeElement?.getAttribute('aria-describedby') ?? '')
      expect(openId, 'the focused trigger names its panel').not.toBe('')
      const panel = page.locator(`[data-provenance="${openId}"]`)
      await expect
        .poll(() => panel.evaluate((el) => el.getBoundingClientRect().width), { message: 'focus opens the panel' })
        .toBeGreaterThan(1)

      // Escape closes it WITHOUT moving focus — SC 1.4.13 "dismissible"
      // (components/figure/provenance-dismiss.tsx, one listener for the document).
      await page.keyboard.press('Escape')
      await expect
        .poll(() => panel.evaluate((el) => el.getBoundingClientRect().width), { message: 'Escape dismisses the panel' })
        .toBeLessThanOrEqual(1)
      const afterEscape = await panel.evaluate((el) => {
        const s = getComputedStyle(el)
        return { display: s.display, visibility: s.visibility }
      })
      expect(afterEscape.display, 'dismissed: still in the accessibility tree').not.toBe('none')
      expect(afterEscape.visibility, 'dismissed: still in the accessibility tree').not.toBe('hidden')

      // And Tab away closes it too. Moving focus has always been a close; Escape is the one
      // that works without moving anything, which is what the success criterion asks for.
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect
        .poll(() => panel.evaluate((el) => el.getBoundingClientRect().width), { message: 'focus leaving closes the panel' })
        .toBeLessThanOrEqual(1)
      await ctx.close()
    }
  })

  /* The half that matters, and the half a keyboard test cannot reach: SC 1.4.13 requires a
     popover opened by HOVER to be dismissible without moving the pointer. Focus is easy —
     blur it. Hover is not: the pointer is still over the number (the trigger IS the value
     since 24 Sep 2026) and `:hover` is still true after Escape, so the only way to suppress
     it is the `data-prov-dismissed` flag the stylesheet reads. This asserts the pointer
     never moved.

     OPEN IS READ FROM `clip-path`, NOT THE WIDTH (24 Sep 2026). A hover opens after 300ms:
     the open geometry applies at once and only the clip waits (a zero-length, delayed
     transition from `inset(50%)` to `inset(-24px)`, app/globals.css), so a width > 1 is
     already true while the panel is still invisible and would prove nothing. The clip is
     what the reader sees. */
  test('Escape dismisses a HOVER-opened provenance popover without moving the pointer', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.northwindOwner)
      const page = await ctx.newPage()
      await go(page, `/${locale}/register`)
      const trigger = page.locator('[data-provenance-trigger]').first()
      await trigger.waitFor()
      const id = (await trigger.getAttribute('aria-describedby')) ?? ''
      const panel = page.locator(`[data-provenance="${id}"]`)

      await trigger.hover()
      await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).clipPath), { message: 'hover opens it (after its 300ms delay)' }).not.toBe('inset(50%)')

      await page.keyboard.press('Escape')
      await expect
        .poll(() => panel.evaluate((el) => el.getBoundingClientRect().width), { message: 'Escape dismisses it' })
        .toBeLessThanOrEqual(1)
      expect(await panel.evaluate((el) => getComputedStyle(el).clipPath), 'Escape dismisses it: clipped again').toContain('50%')
      expect(
        await page.evaluate(() => !!document.querySelector('.prov:hover')),
        'the pointer never moved — that is the whole point of "dismissible"',
      ).toBe(true)
      await ctx.close()
    }
  })

  for (const where of [
    { name: 'sell (one screen)', path: '/market/transfers/new', seat: U.northwindTrader },
    { name: 'matching', path: withQuery(routes.desk.transfer(id('listing:northwind:azure-ptu')), { step: 'match' }), seat: U.desk },
    { name: 'clock', path: routes.admin.tools, seat: U.opsAdmin },
    { name: 'inputs', path: routes.index.inputs, seat: U.indexAdmin },
  ]) {
    test(`focus is visible on every Tab stop: ${where.name}`, async ({ browser }, info) => {
      for (const locale of localesFor(info.project.name)) {
        const ctx = await contextFor(browser, where.seat)
        const page = await ctx.newPage()
        await go(page, `/${locale}${where.path}`)
        const stops = (await tabStops(page, 30)).filter((s) => s.tag !== 'body')
        expect(stops.length, 'the page has Tab stops').toBeGreaterThan(0)
        expect.soft(stops.filter((s) => !s.visible).map((s) => `${s.tag} "${s.label}"`), `${locale}${where.path}: focus indicator on every stop`).toEqual([])
        await ctx.close()
      }
    })
  }
})

test.describe('a11y — the bottom bar at 390', () => {
  /* Measured on the shipped chrome at the phone size the fold is asserted at (390×760,
     ui-rules §2 "The fold"). The bar is fixed below `md` in the customer areas; at 1440 it
     is not rendered, so this is the only width at which it can be checked. /market is checked
     too: since Wave 2 the bar is the customer menu there as everywhere, and "Your transfers"
     keeps its own view strip at every width. */
  for (const where of [
    { name: 'register', path: routes.register.root, seat: U.northwindOwner },
    { name: 'market', path: withQuery(routes.market.root, { i: 'azure_ptu' }), seat: U.northwindTrader },
  ]) {
    test(`the bottom bar at 390 is a labelled nav of ≥44px links: ${where.name}`, async ({ browser }, info) => {
      for (const locale of localesFor(info.project.name)) {
        const ctx = await browser.newContext({ storageState: await storageStateFor(where.seat, { verify: true }), viewport: { width: 390, height: 760 } })
        const page = await ctx.newPage()
        await go(page, `/${locale}${where.path}`)
        await page.locator('main').waitFor()

        const bar = page.locator('nav[data-testid="bottom-bar"]')
        await expect(bar, 'the bottom bar renders below md').toBeVisible()
        expect(((await bar.getAttribute('aria-label')) ?? '').trim(), 'the bar is a NAMED landmark (common.shell.bottomBar)').not.toBe('')

        const links = bar.locator('a[href]')
        const n = await links.count()
        expect(n, 'the bar carries the area\'s rail items, not one').toBeGreaterThanOrEqual(2)
        const small: string[] = []
        for (let i = 0; i < n; i++) {
          const box = await links.nth(i).boundingBox()
          const name = ((await links.nth(i).innerText()) || (await links.nth(i).getAttribute('aria-label')) || '').trim()
          if (!box || box.width < 44 || box.height < 44) small.push(`"${name}" ${box ? `${Math.round(box.width)}×${Math.round(box.height)}` : 'not laid out'}`)
        }
        expect.soft(small, `${locale}: every bottom-bar link is at least 44×44`).toEqual([])
        expect.soft(await bar.locator('a[aria-current="page"]').count(), `${locale}: exactly one bottom-bar item is the current page`).toBe(1)

        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        const blocking = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        for (const v of result.violations.filter((x) => !blocking.includes(x))) {
          info.annotations.push({ type: `axe-${v.impact ?? 'minor'}`, description: `${locale} ${where.name}@390: ${v.id} (${v.nodes.length})` })
        }
        expect.soft(
          blocking.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join(' | ')}`),
          `/${locale}${where.path} at 390: zero serious/critical axe violations`,
        ).toEqual([])
        await ctx.close()
      }
    })
  }
})

test.describe('a11y — no bar where no menu entry owns the page (D1) at 390', () => {
  /* D1 (Round 4 · Part 1, 11 Oct 2026; components/app/shell.tsx BOTTOM_BAR_MAX): Settings lights
     no entry of the customer menu, so it draws no bottom bar — a bar with nothing lit is the rule
     "exactly one current" broken — and the sticky header's back link (to Home) is the way back.
     The measure calls a customer page with neither "a dead end" (e2e/fixtures/measure.ts). */
  test('/settings at 390 as the owner: no bottom bar, the back link visible, axe clean', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await browser.newContext({ storageState: await storageStateFor(U.northwindOwner, { verify: true }), viewport: { width: 390, height: 760 } })
      const page = await ctx.newPage()
      await go(page, `/${locale}${routes.settings.root}`)
      await page.locator('main').waitFor()

      await expect(page.locator('nav[data-testid="bottom-bar"]'), `${locale}: no bottom bar on a page no menu entry owns`).toHaveCount(0)
      const back = page.locator('header [data-shell-back]')
      await expect(back, `${locale}: the header's back link is the way back`).toBeVisible()
      expect(((await back.getAttribute('aria-label')) ?? '').trim(), 'the back link is named by where it goes').not.toBe('')
      const box = await back.boundingBox()
      expect(box && box.x + box.width <= 390 + 1, `${locale}: the back link is on the screen`).toBe(true)
      expect(await page.locator('main [data-shell-chrome]').count(), `${locale}: the chrome is outside <main>`).toBe(0)

      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const blocking = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      for (const v of result.violations.filter((x) => !blocking.includes(x))) {
        info.annotations.push({ type: `axe-${v.impact ?? 'minor'}`, description: `${locale} settings@390: ${v.id} (${v.nodes.length})` })
      }
      expect.soft(
        blocking.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join(' | ')}`),
        `/${locale}${routes.settings.root} at 390: zero serious/critical axe violations`,
      ).toEqual([])
      await ctx.close()
    }
  })
})

// ── the market workspace (M2) ────────────────────────────────────────────────────────────

/** How many Tab presses a keyboard reader may need to reach anything on the Market: the skip
 *  link, the header, the rail, the header's action, the capacity picker and its line, the view
 *  strip and the ⋯ menu all sit before the last row. Generous on purpose — the claim is
 *  reachability, not a count. */
const WORKSPACE_TABS = 220

/** The index of the focused element among `selector`'s matches, or −1. */
async function focusedIndex(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => Array.from(document.querySelectorAll(sel)).indexOf(document.activeElement as Element), selector)
}

/** pathname + search of a link's href, resolved against the page (an `<a href>` from
 *  next-intl's Link is locale-prefixed and relative). */
async function targetOf(page: Page, selector: string, index: number): Promise<string> {
  const href = (await page.locator(selector).nth(index).getAttribute('href')) ?? ''
  const u = new URL(href, page.url())
  return `${u.pathname}${u.search}`
}

const here = (page: Page) => {
  const u = new URL(page.url())
  return `${u.pathname}${u.search}`
}

/** The APG roving-tabindex contract on one table's rows (components/app/data-table.tsx
 *  `keyboardNavigation`): the rows' primary links are ONE Tab stop, ↓ ↑ Home End move
 *  between them, Tab leaves the table and Shift+Tab comes back to the row the reader was on.
 *  Returns the selector of the primary links, focused on the first row. */
async function expectRovingRows(page: Page, host: string, label: string): Promise<string> {
  const rows = `${host} [role="region"][tabindex="0"] tbody a[data-primary]`
  const n = await page.locator(rows).count()
  expect(n, `${label}: the table lists rows with a primary link (data-primary)`).toBeGreaterThan(0)
  expect(
    await page.locator(rows).evaluateAll((as) => as.filter((a) => (a as HTMLElement).tabIndex === 0).length),
    `${label}: exactly one row link is a Tab stop`,
  ).toBe(1)
  expect(await tabTo(page, rows, WORKSPACE_TABS), `${label}: Tab reaches the rows`).toBe(true)
  const start = await focusedIndex(page, rows)

  await page.keyboard.press('ArrowDown')
  expect(await focusedIndex(page, rows), `${label}: ↓ moves to the next row`).toBe(Math.min(start + 1, n - 1))
  await page.keyboard.press('ArrowUp')
  expect(await focusedIndex(page, rows), `${label}: ↑ moves back`).toBe(start)
  await page.keyboard.press('End')
  expect(await focusedIndex(page, rows), `${label}: End moves to the last row`).toBe(n - 1)
  await page.keyboard.press('Home')
  expect(await focusedIndex(page, rows), `${label}: Home moves to the first row`).toBe(0)

  // ONE stop: Tab leaves the rows altogether, and Shift+Tab lands back on the row we left.
  await page.keyboard.press('Tab')
  expect(await focusedIndex(page, rows), `${label}: Tab leaves the table instead of walking its rows`).toBe(-1)
  await page.keyboard.press('Shift+Tab')
  expect(await focusedIndex(page, rows), `${label}: Shift+Tab returns to the row the reader was on`).toBe(0)
  return rows
}

test.describe('a11y — the Market, by keyboard', () => {
  test.describe.configure({ timeout: 300_000 })

  test('the view choice is a Tab stop and Enter opens it; ← → never leave the choice in a trap', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      const ctx = await contextFor(browser, U.northwindTrader)
      const page = await ctx.newPage()
      await go(page, `/${locale}${routes.market.root}`)
      // Round 4 · D7: the Open · History · Money strip is ONE <ViewSelect> (components/app/blotter.tsx),
      // a Radix combobox whose trigger names the current view.
      const tabs = page.locator('[data-blotter-tabs]')
      const choice = '[data-blotter-tabs] [role="combobox"]'
      await expect(tabs, 'the view choice shows at every width').toBeVisible()
      await expect(page.locator(choice), 'Open is the current view').toHaveText(msg(locale, 'market-common', 'views.open'))

      expect(await tabTo(page, choice, WORKSPACE_TABS), `${locale}: the view choice is a Tab stop`).toBe(true)
      // Arrow keys with the list closed do not trap focus: the reader stays where Tab put them.
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowLeft')
      expect(await page.evaluate(() => !!document.activeElement?.closest('[data-blotter-tabs]')), `${locale}: focus is still on the view choice`).toBe(true)
      await expect(page.getByRole('listbox'), `${locale}: ← → open nothing`).toHaveCount(0)

      // Enter opens the list on the current view; ↓ moves to History; Enter chooses it.
      await page.keyboard.press('Enter')
      const list = page.getByRole('listbox')
      await expect(list.getByRole('option', { name: msg(locale, 'market-common', 'views.open') }), `${locale}: Enter opens the list on the current view`).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(list.getByRole('option', { name: msg(locale, 'market-common', 'views.history') }), `${locale}: ↓ moves to History`).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/[?&]view=history(&|$)/)
      await expect(page.locator(choice), 'Enter made History the current view').toHaveText(msg(locale, 'market-common', 'views.history'))
      await ctx.close()
    }
  })

  test('the rows of "Your transfers" are one Tab stop; ↓ End Home move, Enter opens the sheet, Escape returns focus to the row', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      // The owner without a grant: every row's control is its name, opening the transfer sheet.
      const ctx = await contextFor(browser, U.northwindOwner)
      const page = await ctx.newPage()
      await go(page, `/${locale}${routes.market.root}`)
      const rows = await expectRovingRows(page, '[data-blotter]', `${locale} your transfers`)

      const target = await targetOf(page, rows, 0)
      expect(target, 'a row opens the transfer sheet').toMatch(/[?&]sheet=transfer&id=[0-9a-f-]{36}/)
      await page.keyboard.press('Enter')
      await expect.poll(() => here(page), { message: 'Enter follows the row link' }).toBe(target)
      const sheet = page.getByRole('dialog')
      await expect(sheet).toBeVisible()
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), { message: 'focus moves into the sheet' }).toBe(true)

      const sheetId = new URL(page.url()).searchParams.get('id') ?? ''
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(page).not.toHaveURL(/[?&]sheet=/)
      await expect
        .poll(() => page.evaluate((sid) => !!document.activeElement?.matches(`main a[href*="sheet=transfer&id=${sid}"]`), sheetId), {
          message: 'focus returns to the link that opened the sheet (WCAG 2.4.3)',
        })
        .toBe(true)
      await ctx.close()
    }
  })

  test('a pasted sheet URL: Escape closes it and focus goes to the inbox bell or main', async ({ browser }, info) => {
    for (const locale of localesFor(info.project.name)) {
      /* A pasted transfer sheet for an id that names nothing: no row on the page links to it, so the
         sheet has no opener (Lakeshore's seeded request, which this used, left with the demo set). */
      const ctx = await contextFor(browser, U.bosphorusOwner)
      const page = await ctx.newPage()
      const sheetId = NOBODY
      await go(page, `/${locale}${routes.market.sheet('transfer', sheetId)}`)
      const sheet = page.getByRole('dialog')
      await expect(sheet).toBeVisible()
      expect(await page.locator(`main a[href*="sheet=transfer&id=${sheetId}"]`).count(), 'no opener on the page').toBe(0)
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect
        .poll(() => page.evaluate(() => !!document.activeElement?.matches('[data-inbox-trigger], #main')), { message: 'focus lands on the bell, or on main' })
        .toBe(true)
      await ctx.close()
    }
  })
})
