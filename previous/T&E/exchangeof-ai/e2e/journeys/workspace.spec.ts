/* THE MARKET BY ROLE, END TO END (W2-L3, 25 Sep 2026; BUILD-SPEC §3.3, §3.10; DECISIONS-SPEC
   §3.3 L3).

   /market draws what the seat can do and nothing else: "Sell capacity" for a seat that sells,
   the capacity region for a seat that buys, one line naming who acts for a seat that does
   neither — and "Your transfers" for everyone, each row one control. This journey proves the
   parts no unit test can — the ones that only exist when a server, a database and a browser
   meet — in the project's locale, as the seats that use them, on the seed as it is (the
   business clock at CLOCK_EPOCH; since Round 3 · Stage 5 azure_ptu, vertex_gsu, neocloud_top
   and anthropic_pt are posted, openai_gc takes requests, bedrock_pt is the desk's). The seats
   are the demo set's (Round 3 · Stage 3, `WALKTHROUGH.users`):

     · each seat sees only its tools: Anadolu Enerji's Seller "Sell capacity" and no capacity
       region; its Buyer the capacity region and no Sell button; Northwind's Trader both; the
       Northwind owner (no grant) one line naming Helen Vasquez and no row action; every row of
       "Your transfers" holds at most one control; the view strip carries no digit;
     · the Ask sheet on an instrument that takes no requests (azure_ptu, posted) is one sentence
       and no form; the old `?ticket=request&i=azure_ptu` lands on `?i=azure_ptu`; Buy on an
       offer that is not on the posted book (Anadolu Enerji's, still with compliance) is one
       sentence and no form, and so is Buy on a pasted `bad-id`;
     · a stranger opening another organisation's request as a sheet gets exactly the sheet a
       nonexistent id gets (the demo set seeds no open request, and wants.spec.ts resets the
       database between rfq.spec.ts and this file, so the test opens one itself from the Ask
       sheet as Anadolu Enerji's Buyer, the way rfq.spec.ts does); `?sheet=transfer&id=bad-id`
       is a 200 with the sheet's E0 and no console error, and the sheet closes on its own Close
       button;
     · the activity sheet's figures are the same strings in /en and /tr (PRD §2.11);
     · at 390 a row of "Your transfers" opens its sheet without scrolling the document;
     · the bare-digit gate reads a portalled sheet (the negative control for
       e2e/fixtures/figures.ts "two roots");
     · every Buy button opens `routes.market.buy(id)`, and a verified buyer without a history
       licence (Northwind's Trader: the licences are Anadolu Enerji's and Bosphorus's) finds
       "Price chart" in the capacity region (charts-audience test 21).

   The posted-book journey that used to be part two (flip azure_ptu to posted, list two offers,
   buy one) moved with the Buy sheet to e2e/journeys/market-happy.spec.ts (W2-L5). */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { bareDigits } from '../fixtures/figures'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

// Every journey starts on the walkthrough clocks and leaves them there (e2e/fixtures/isolation.ts).
isolateJourney(test)

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

const U = WALKTHROUGH.users
/** A verified customer who buys and holds no history licence (charts-audience §9, test 21):
 *  Northwind's Trader — the seeded licences are Anadolu Enerji's and Bosphorus's
 *  (db/seed/index-area.ts). */
const UNLICENSED_BUYER = U.northwindTrader
/** A seat the Market refuses by URL (finance has no market verb; R24). */
const FINANCE = 'anadolu-enerji-finance@anadolu-enerji.example'

/** A well-formed uuid that names nothing: the E0 a stranger must not be able to tell apart. */
const NOBODY = '6f1d3b0e-9c2a-4e57-8b1f-0a2b3c4d5e6f'
/** The seed's Northwind offer on azure_ptu, listed and posted (db/seed/market-seller.ts). */
const DESK_LISTING = id('listing:northwind:azure-ptu')
/** An offer not on the posted book: Anadolu Enerji's TRY offer, held at `kyb_cleared` for
 *  compliance's review of its declaration (db/seed/market-seller.ts). */
const NOT_POSTED = id(WALKTHROUGH.rows.anadoluPrecheckListing)

const market = (q: Record<string, string>) => withQuery(routes.market.root, q)

async function seat(browser: Browser, email: string, viewport?: { width: number; height: number }): Promise<BrowserContext> {
  return browser.newContext({ storageState: await storageStateFor(email, { verify: true }), ...(viewport ? { viewport } : {}) })
}

/** Open a Market URL and wait for it to hydrate (a keyed Suspense streams after `load`). */
async function open(page: Page, locale: Locale, path: string): Promise<void> {
  const res = await page.goto(`/${locale}${path}`)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

/** The open sheet, once its keyed Suspense has replaced the ghost record with the body. */
async function openSheet(page: Page) {
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  await expect(sheet.locator('.shimmer')).toHaveCount(0, { timeout: 20_000 })
  return sheet
}

/** The sheet's text with the record id taken out, so "the same answer" compares the answer
 *  and not an id a title may echo. */
async function sheetText(page: Page, recordId: string): Promise<string> {
  const text = await (await openSheet(page)).innerText()
  return text.split(recordId).join('<id>').replace(/\s+/g, ' ').trim()
}

/** The figure family's strings inside one panel, in document order (see e2e/fixtures/figures.ts):
 *  `<Figure>` values, `<FigureCell>` faces, `<Stamp>` (`<time>`) and `<Rate>`/`<Money>`
 *  (`.tabular-nums`). Only strings with a digit. */
async function panelFigureStrings(page: Page, panel: string): Promise<string[]> {
  return page.evaluate(
    (sel) =>
      Array.from(
        document.querySelectorAll(
          [`${sel} [data-figure-value]`, `${sel} [data-figure-cell] > span:first-child`, `${sel} time`, `${sel} .tabular-nums`].join(', '),
        ),
      )
        .map((e) => (e.firstChild?.textContent ?? e.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter((t) => /\d/.test(t)),
    panel,
  )
}

/** Every row of "Your transfers" holds at most one control (an <a> or a <button>). */
async function controlsPerRow(page: Page): Promise<number[]> {
  return page.locator('[data-blotter] tbody tr').evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('a, button').length))
}

test.describe('the Market by role — on the seed', () => {
  test.describe.configure({ timeout: 180_000 })

  test('each seat sees only its tools', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)

    // A Seller sells: "Sell capacity", and no capacity region.
    const signing = await seat(browser, U.anadoluEnerjiSigning)
    const s = await signing.newPage()
    await open(s, locale, routes.market.root)
    await expect(s.locator('[data-workspace]')).toHaveAttribute('data-seat', 'seller')
    await expect(s.locator('[data-sell]'), 'Sell capacity in the header').toBeVisible()
    await expect(s.locator('[data-sell]')).toHaveText(msg(locale, 'market-common', 'header.sell'))
    await expect(s.locator('[data-workspace-region="capacity"]'), 'a seller has no capacity region').toHaveCount(0)
    await expect(s.locator('[data-market-authority]')).toHaveCount(0)
    for (const n of await controlsPerRow(s)) expect(n, 'one control per row').toBeLessThanOrEqual(1)
    await signing.close()

    // A Buyer buys: the capacity region, and no Sell button.
    const buyer = await seat(browser, U.anadoluEnerjiBuyer)
    const b = await buyer.newPage()
    await open(b, locale, routes.market.root)
    await expect(b.locator('[data-workspace]')).toHaveAttribute('data-seat', 'buyer')
    await expect(b.locator('[data-workspace-region="capacity"]')).toBeVisible()
    await expect(b.locator('[data-instrument-select]')).toBeVisible()
    await expect(b.locator('[data-sell]'), 'a buyer has no Sell button').toHaveCount(0)
    for (const n of await controlsPerRow(b)) expect(n, 'one control per row').toBeLessThanOrEqual(1)
    await buyer.close()

    // A Trader (Round 3 · Stage 3) does both: "Sell capacity" and the capacity region.
    const trader = await seat(browser, U.northwindTrader)
    const t = await trader.newPage()
    await open(t, locale, routes.market.root)
    await expect(t.locator('[data-workspace]')).toHaveAttribute('data-seat', 'both')
    await expect(t.locator('[data-sell]')).toBeVisible()
    await expect(t.locator('[data-workspace-region="capacity"]')).toBeVisible()
    for (const n of await controlsPerRow(t)) expect(n, 'one control per row').toBeLessThanOrEqual(1)
    await trader.close()

    // An owner without a grant does neither: one line naming who acts, and nothing to press in its rows.
    const owner = await seat(browser, U.northwindOwner)
    const o = await owner.newPage()
    await open(o, locale, routes.market.root)
    await expect(o.locator('[data-workspace]')).toHaveAttribute('data-seat', 'reader')
    await expect(o.locator('[data-market-authority]'), 'the owner reads who can sell').toContainText('Helen Vasquez')
    await expect(o.locator('[data-sell]')).toHaveCount(0)
    await expect(o.locator('[data-workspace-region="capacity"]')).toHaveCount(0)
    await expect(o.locator('[data-blotter] [data-row-action]'), 'no row action for a seat that acts on nothing').toHaveCount(0)
    for (const n of await controlsPerRow(o)) expect(n, 'one control per row').toBeLessThanOrEqual(1)
    // The views are one select (Round 4 · D7) naming the current view and nothing else: no count, no digit.
    expect((await o.locator('[data-blotter-tabs]').innerText()).trim()).not.toMatch(/\d/)
    await expect(o.locator('[data-blotter-tabs] [role="combobox"]')).toHaveText(msg(locale, 'market-common', 'views.open'))
    await owner.close()
  })

  test('Ask on an instrument that takes no requests is one sentence and no form; the old ?ticket=request lands on the instrument', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.ask('azure_ptu'))
    const sheet = await openSheet(page)
    await expect(sheet.locator('form'), 'no request form on an instrument that takes no requests').toHaveCount(0)

    // The pre-Wave-2 URL answers with where it meant (legacyMarketHref, after the gate).
    await page.goto(`/${locale}${market({ ticket: 'request', i: 'azure_ptu' })}`)
    await page.waitForURL((u) => !u.searchParams.has('ticket'), { timeout: 15_000 })
    const at = new URL(page.url())
    expect(`${at.pathname}${at.search}`).toBe(`/${locale}${market({ i: 'azure_ptu' })}`)
    await ctx.close()
  })

  test('Buy on an offer not on the posted book, or on a pasted bad id, is one sentence and nothing to press', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    for (const offer of [NOT_POSTED, 'bad-id']) {
      await open(page, locale, routes.market.buy(offer))
      const sheet = await openSheet(page)
      await expect(sheet.locator('form'), `${offer}: no Buy form`).toHaveCount(0)
      // An offer not on the posted book has no Buy button naming it either.
      await expect(page.locator(`[data-buy="${offer}"]`)).toHaveCount(0)
    }
    expect(errors, 'no page error for a pasted non-uuid').toEqual([])
    await ctx.close()
  })

  test("a stranger's request sheet is the E0 a nonexistent id gets; its owner sees the record", async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    /* The demo set (Round 3 · Stage 3) seeds no open request for prices — Lakeshore's left with its
       organisation — and the one rfq.spec.ts opens is gone by the time this file runs: wants.spec.ts
       sits between them in file order and resets the database after itself. So the request is
       opened here, the way rfq.spec.ts opens it: Anadolu Enerji's Buyer asks for prices on
       openai_gc (the one instrument that takes requests) from the Ask sheet, and the new open
       `market.rfq` row is the exhibit. The stranger is a buyer of the other Turkish company. */
    const buyerTenant = id(WALKTHROUGH.slice.buyer)
    const openBefore = await readDb(async (sql) => (await sql<{ id: string }[]>`
      SELECT id::text AS id FROM market.rfq WHERE tenant_id = ${buyerTenant}::uuid`).map((r) => r.id))
    const asker = await seat(browser, U.anadoluEnerjiBuyer)
    const askPage = await asker.newPage()
    await open(askPage, locale, routes.market.ask('openai_gc'))
    const ask = askPage.getByRole('dialog')
    const form = ask.locator('[data-rfq-form]').first()
    await expect(form, 'openai_gc takes requests: the Ask sheet is a form').toBeVisible({ timeout: 20_000 })
    const units = form.locator('input[name="units"]')
    const lot = await units.getAttribute('data-min-lot')
    await units.fill(lot && Number(lot) > 0 ? String(Number(lot) * 2) : '50000')
    await ask.getByTestId('ask-submit').click()
    let rfqId = ''
    await expect
      .poll(async () => {
        const rows = await readDb(async (sql) => (await sql<{ id: string }[]>`
          SELECT id::text AS id FROM market.rfq WHERE tenant_id = ${buyerTenant}::uuid AND state = 'open'`).map((r) => r.id))
        rfqId = rows.find((r) => !openBefore.includes(r)) ?? ''
        return rfqId
      }, { timeout: 30_000, message: 'one new open request' })
      .not.toBe('')
    await asker.close()
    const STRANGER_BUYER = U.bosphorusOwner

    const stranger = await seat(browser, STRANGER_BUYER)
    const page = await stranger.newPage()
    await open(page, locale, market({ i: 'openai_gc', sheet: 'request', id: rfqId }))
    const theirs = await sheetText(page, rfqId)
    await expect(page.getByRole('dialog').locator('[data-request-sheet]'), 'no record for a stranger').toHaveCount(0)
    await expect(page.getByRole('dialog').locator('table'), 'no quotes table for a stranger').toHaveCount(0)
    await open(page, locale, market({ i: 'openai_gc', sheet: 'request', id: NOBODY }))
    const nobody = await sheetText(page, NOBODY)
    expect(theirs, 'another organisation\'s request reads exactly like a request that does not exist').toBe(nobody)
    await stranger.close()

    // The control: the same sheet renders the record for the seat that asked.
    const owner = await seat(browser, U.anadoluEnerjiBuyer)
    const own = await owner.newPage()
    await open(own, locale, market({ i: 'openai_gc', sheet: 'request', id: rfqId }))
    expect(await sheetText(own, rfqId), 'the owner is not shown the E0').not.toBe(nobody)
    await expect(own.getByRole('dialog').locator('[data-request-sheet]'), 'the owner reads the request').toHaveCount(1)
    await owner.close()
  })

  test('?sheet=transfer&id=bad-id is a 200 with the E0 sentence and no console error, and Close closes it', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.northwindTrader)
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))

    await open(page, locale, routes.market.sheet('transfer', 'bad-id'))
    const bad = await sheetText(page, 'bad-id')
    await expect(page.getByRole('dialog').locator('[data-transfer-sheet]'), 'no record for a non-uuid').toHaveCount(0)
    await expect(page.getByRole('dialog')).toContainText(msg(locale, 'market-common', 'sheet.notFound'))
    expect(errors.filter((e) => !/favicon/.test(e)), 'no console error for a pasted non-uuid').toEqual([])

    // The same answer as a well-formed id that names nothing (never a 500, never a crash in ::uuid)…
    await open(page, locale, routes.market.sheet('transfer', NOBODY))
    expect(await sheetText(page, NOBODY), 'bad-id and an unknown uuid get one E0').toBe(bad)
    // …and not the answer a real record gets.
    await open(page, locale, routes.market.sheet('transfer', DESK_LISTING))
    await expect((await openSheet(page)).locator('[data-transfer-sheet]')).toHaveCount(1)
    expect(await sheetText(page, DESK_LISTING)).not.toBe(bad)

    // The sheet's own Close button, named in the reader's language (common.sheet.close).
    await page.getByRole('dialog').getByRole('button', { name: msg(locale, 'common', 'sheet.close'), exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/[?&]sheet=/)
    expect(errors.filter((e) => !/favicon/.test(e)), 'no console error on the whole round').toEqual([])
    await ctx.close()
  })

  test('the activity sheet prints the same figure strings in /en and /tr', async ({ browser }) => {
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    /* azure_ptu → the demo set's instrument with a published reference (Series A) and a list rate,
       so the header states numbers whatever the weekly counts are (vertex_gsu's prints left with
       the organisations the demo set dropped, Round 3 · Stage 3). */
    const read = async (l: Locale) => {
      await open(page, l, market({ i: 'azure_ptu', sheet: 'activity' }))
      await openSheet(page)
      return panelFigureStrings(page, '[role="dialog"]')
    }
    const en = await read('en')
    expect(en.length, 'the sheet states its numbers through the figure family').toBeGreaterThan(0)
    expect(await read('tr'), 'the same number strings in both locales').toEqual(en)
    await ctx.close()
  })

  test('at 390 a row of "Your transfers" opens its sheet without scrolling the document', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.northwindTrader, { width: 390, height: 760 })
    const page = await ctx.newPage()
    await open(page, locale, routes.market.root)

    const row = page.locator('[data-blotter] tbody a[data-primary][href*="sheet=transfer"]').first()
    await expect(row, 'the rows show on a phone, no region switch in the way').toBeVisible()
    /* Give the document somewhere to scroll to, then park the row a little below the header:
       with the page at the top a "did not scroll to the top" check is true of anything. */
    await page.evaluate(() => {
      const spacer = document.createElement('div')
      spacer.setAttribute('data-test-spacer', '')
      spacer.style.height = '1600px'
      document.body.appendChild(spacer)
    })
    await row.evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY
      window.scrollTo(0, Math.max(0, top - 160))
    })
    const before = await page.evaluate(() => window.scrollY)
    expect(before, 'the document is scrolled before the click').toBeGreaterThan(0)

    await row.click()
    await expect(page).toHaveURL(/[?&]sheet=transfer&id=[0-9a-f-]{36}/)
    await openSheet(page)
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before), 'the click did not scroll the document').toBeLessThanOrEqual(1)
    await ctx.close()
  })

  test('the bare-digit gate reads an open sheet: a <span>42</span> injected into the dialog is reported', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.northwindTrader)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.sheet('transfer', DESK_LISTING))
    const sheet = await openSheet(page)

    const before = await bareDigits(page)
    await sheet.evaluate((el) => {
      const span = document.createElement('span')
      span.textContent = '42'
      el.appendChild(span)
    })
    const after = await bareDigits(page)
    expect(after, 'the portalled dialog is walked: the injected bare number is found').toContain('42')
    expect(after, 'and it is the only thing that changed').toEqual([...before, '42'])
    await ctx.close()
  })

  test('every Buy opens routes.market.buy(id); a verified buyer without a licence finds "Price chart" (charts test 21)', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, UNLICENSED_BUYER)
    const page = await ctx.newPage()
    await open(page, locale, market({ i: 'openai_gc' }))
    const region = page.locator('[data-workspace-region="capacity"]')
    await expect(region).toBeVisible()
    for (const a of await page.locator('[data-buy]').all()) {
      const offer = (await a.getAttribute('data-buy')) ?? ''
      expect(await a.getAttribute('href')).toBe(`/${locale}${routes.market.buy(offer)}`)
    }
    // Round 4 · D7: "Activity" and "Price chart" are one ⋯ at the capacity line's end — still two clicks.
    await region.locator('[data-more-menu="capacity"]').click()
    const link = page.locator('[role="menu"] [data-chart-link]')
    await expect(link, 'the capacity ⋯ names the price chart').toHaveText(new RegExp(msg(locale, 'charts', 'link.priceChart')))
    await link.click()
    await expect(page).toHaveURL(/\/series\//)
    await expect(page.locator('[data-chart]').first()).toBeVisible({ timeout: 20_000 })
    await ctx.close()
  })

  test('a refusal on the Market is found by its code, never by its words', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, FINANCE)
    const page = await ctx.newPage()
    await page.goto(`/${locale}${routes.market.root}`)
    await expect(page.locator('[role="alert"][data-refusal-code="permission_denied"]').first()).toBeVisible()
    await ctx.close()
  })
})
