/* THE PRICE CHART, END TO END (charts spec §8.4, tests 1–19; lane D1, 25 Sep 2026; test 20 — Prices,
   two clicks from the menu — Round 3 · Stage 2, 9 Oct 2026).

   Who sees what (C10, widened by the founder's answer 1 of 25 Sep 2026): a chart is served to
   every verified customer, history licensees, index staff and the regulator. On the gate seed (the
   demo set, Round 3 · Stage 3) that is:
     · Anadolu Enerji (a `feed` licence; its Buyer is the licensee seat here) and Bosphorus
       (`terminal`) — licensees;
     · Northwind (T2, no licence) and every other seeded customer — the `customer` audience: the
       same chart, without the stamped Save / Copy image (Q-F7);
     · the index administrator — the index audience, and the only one with the p10–p90 band,
       on /index/series/[id];
     · the regulator's reader — the regulator audience, on /series/[id].
   A desk seat (te_staff), a provider seat and the signed-out reader are REFUSED: they get today's
   headline page with one access line (`[data-chart-access]`), no chart and no chart point
   anywhere in what the server sent. The history API stays licensed (tests/actions/index).

   The data (db/seed/index-area.ts, S-1): Series B publishes every day from −120 to −1 of the
   walkthrough epoch, with two assessment days; Series C has two published days (thin). The
   facts a test compares against are read from the database as the superuser (e2e/fixtures/db.ts
   `readDb`, read-only), never typed in here.

   ROBUSTNESS. Every visible word is looked up in messages/<locale>/*.json (e2e/fixtures/
   messages.ts), so the file runs unchanged in the `en` and `tr` projects. Every context records
   the origin of every request it makes: test 11 — no third-party request — is asserted at the
   end of EVERY test here, not in one test of its own. The Technical engine loads through a
   dynamic import, so every Technical step first waits for its canvas. What only a real browser
   can say (the full-screen API, the clipboard) is skipped with a named annotation where the
   browser does not offer it, never passed silently. */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { baseURL, storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { columnProvenanceFindings, expectAmberOnlyOnTransacted } from '../fixtures/figures'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

// Every journey starts on the walkthrough clocks and leaves them there (e2e/fixtures/isolation.ts).
isolateJourney(test)

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

const U = WALKTHROUGH.users
/** The licensee seat: Anadolu Enerji holds the `feed` licence (db/seed/index-area.ts) and its
 *  Buyer a market seat — the job Lakeshore's buyer did before the demo set. */
const LICENSEE = U.anadoluEnerjiBuyer
/** db/seed/index-area.ts: Series B (120 published days, S-1) and Series C (two — thin). */
const SERIES_B = 'TE.openai_gc.us-east.D2.6-12'
const SERIES_C = 'TE.neocloud_top.us-east.D2.0-3'

const DESKTOP = { width: 1440, height: 810 }
const PHONE = { width: 390, height: 760 }
const NARROW = { width: 320, height: 640 }

const charts = (locale: Locale, path: string) => msg(locale, 'charts', path)
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_m, k: string) => values[k] ?? `{${k}}`)
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const seriesPath = (locale: Locale, code: string, query = '') => `/${locale}/series/${code}${query ? `?${query}` : ''}`
const indexSeriesPath = (locale: Locale, code: string, query = '') => `/${locale}/index/series/${code}${query ? `?${query}` : ''}`

// ── the facts, from the database ───────────────────────────────────────────────────────────

type SeriesFacts = { days: number; lastFlagged: boolean; assessments: number }

/** The published days of a series at their latest revision (value present, n > 0 — the one
 *  predicate every chart reader applies), counted as the superuser. */
async function factsOf(code: string): Promise<SeriesFacts> {
  return readDb(async (sql) => {
    const rows = await sql<{ as_of: string; flagged: boolean }[]>`
      SELECT d.as_of::text AS as_of, d.flagged FROM (
        SELECT DISTINCT ON (p.as_of) p.as_of, p.value, p.n_tx, p.flagged
          FROM index.series_point p JOIN index.series s ON s.id = p.series_id
         WHERE s.code = ${code} AND p.published_at IS NOT NULL
         ORDER BY p.as_of, p.revision_no DESC) d
       WHERE d.value IS NOT NULL AND d.n_tx > 0
       ORDER BY d.as_of`
    return { days: rows.length, lastFlagged: rows[rows.length - 1]?.flagged ?? false, assessments: rows.filter((r) => r.flagged).length }
  })
}

// ── contexts, and what every one of them must never do ─────────────────────────────────────

type Seat = string | null

/** Requests to any origin but the app's own — test 11 (§7.1: zero third-party requests). */
const foreignByContext = new WeakMap<BrowserContext, string[]>()

async function seatContext(browser: Browser, seat: Seat, viewport = DESKTOP): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport, ...(seat ? { storageState: await storageStateFor(seat, { verify: true }) } : {}) })
  const origin = new URL(baseURL()).origin
  const foreign: string[] = []
  foreignByContext.set(context, foreign)
  context.on('request', (r) => {
    let u: URL
    try {
      u = new URL(r.url())
    } catch {
      return
    }
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) return // data:, blob: — local
    if (u.origin !== origin) foreign.push(r.url())
  })
  return context
}

/** Test 11, asserted at the end of every test, then the context is closed. */
async function closeClean(context: BrowserContext, label: string): Promise<void> {
  const foreign = foreignByContext.get(context) ?? []
  await context.close()
  expect(foreign, `${label}: no request may leave this site (charts spec §7.1)`).toEqual([])
}

async function open(page: Page, path: string): Promise<void> {
  const res = await page.goto(path)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

/** The Technical workspace is on screen and its engine has drawn (a dynamic import). */
async function technicalReady(page: Page): Promise<Locator> {
  const host = page.locator('[data-engine="lwc"]')
  await expect(host).toBeVisible({ timeout: 30_000 })
  const canvas = host.locator('canvas').first()
  await expect(canvas).toBeAttached({ timeout: 30_000 })
  await expect.poll(async () => (await canvas.boundingBox())?.width ?? 0, { timeout: 15_000 }).toBeGreaterThan(0)
  return host
}

/** Console errors and warnings, and uncaught page errors — test 12. The browser's own "preloaded
 *  but not used" hint is about the network, not the page, and is left out by name. */
function consoleProblems(page: Page): string[] {
  const out: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return
    if (/was preloaded using link preload but not used/i.test(m.text())) return
    out.push(`${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  return out
}

/** Every HTML document and RSC response the page receives, as text — the flight payload a
 *  client component's props travel in (§7.2). */
function recordFlight(page: Page): { bodies: string[]; settle: () => Promise<void> } {
  const bodies: string[] = []
  const pending: Promise<unknown>[] = []
  page.on('response', (res) => {
    const type = res.headers()['content-type'] ?? ''
    if (!type.includes('text/html') && !type.includes('text/x-component')) return
    pending.push(
      res
        .text()
        .then((t) => bodies.push(t))
        .catch(() => {}),
    )
  })
  return {
    bodies,
    settle: async () => {
      await Promise.all(pending)
    },
  }
}

/** A JSON key as the flight carries it: `"k":` in an RSC body, `\"k\":` inside the HTML's
 *  inline flight strings. */
const jsonKey = (k: string) => new RegExp(`\\\\?"${escapeRe(k)}\\\\?"\\s*:`)

/** §7.2's list, as keys (a bare word such as "seller" is also a message key the client catalogue
 *  ships — `transfers.settlement.side.seller` — so the scan is for the columns and fields that
 *  would carry a party, a percentile or a share, never for words). */
const NEVER_KEYS = [
  'value_p10', 'value_p90', 'lo', 'hi', 'tenant_id', 'seller_tenant_id', 'buyer_tenant_id', 'pair_key', 'contributor_id',
  'attribution', 'basis_composition', 'max_pair_share', 'max_contributor_share', 'face_value', 'seller_count', 'max_seller_share', 'userId',
] as const
/** Keys only a chart POINT carries (FixingPoint `cp` and `mv`; `revisedAt` is also a key of the
 *  client's `charts` catalogue — `panel.revisedAt` — so it proves nothing and is not scanned). */
const POINT_KEYS = ['mv', 'cp'] as const
/** A published day as the flight serialises it: `{"t":"2026-09-13","v":"0.62…"` — the first two
 *  keys of every FixingPoint, in pickExact's order (lib/charts/pick.ts). */
const POINT_SHAPE = /\\?"t\\?"\s*:\s*\\?"\d{4}-\d{2}-\d{2}\\?"\s*,\s*\\?"v\\?"\s*:/

function keysIn(bodies: readonly string[], keys: readonly string[]): string[] {
  return keys.filter((k) => bodies.some((b) => jsonKey(k).test(b)))
}

/** What of a chart point the bodies carry: the point shape and the point-only keys. */
function pointTraces(bodies: readonly string[]): string[] {
  return [...(bodies.some((b) => POINT_SHAPE.test(b)) ? ['{"t":…,"v":…}'] : []), ...keysIn(bodies, POINT_KEYS)]
}

// ── Simple-page reads ──────────────────────────────────────────────────────────────────────

const chartRoot = (page: Page) => page.locator('section[data-chart="price"]')
const slider = (page: Page) => page.locator('[data-chart-slider]')
const foldRows = (page: Page) => page.locator('[data-fold="chart-table"] table tbody tr')

/** The texts of the figure cells of a scope, in document order. */
async function cellTexts(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) =>
    Array.from(root.querySelectorAll('[data-figure-cell] > span:first-child, [data-figure-value]')).map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()),
  )
}

// ═══════════════════════════════════════════════════════════════════════════════════════════

test.describe('charts', () => {
  test.describe.configure({ timeout: 180_000 })

  test('1 · Simple renders for a licensee: the line, the ring, one display figure, ranges with six days', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const facts = await factsOf(SERIES_B)
    const context = await seatContext(browser, LICENSEE)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B))

    const root = chartRoot(page)
    await expect(root).toHaveAttribute('data-mode', 'simple')
    await expect(root).toHaveAttribute('data-series', SERIES_B)
    await expect(root).toHaveAttribute('data-audience', 'licensee')
    await expect(root).toHaveAttribute('data-points', String(facts.days))
    // A licensee's chart never carries the p10–p90 band (C6).
    await expect(page.locator('[data-chart][data-band]')).toHaveCount(0)
    await expect(root.locator('svg[role="img"]').first()).toBeVisible()
    await expect(root.locator('[data-last-point]').first()).toBeAttached()

    // One display figure on the page: the headline the chart moves (plan rule 8).
    await expect(page.locator('[data-figure-value].kpi')).toHaveCount(1)
    const headline = page.locator('[data-figure="series:chart:headline"]')
    await expect(headline).toHaveAttribute('data-source-kind', facts.lastFlagged ? 'assessment' : 'transacted')
    await expectAmberOnlyOnTransacted(page, 'series chart (simple)')

    // Ranges: only 3M · 1Y · All, and only those holding six published days.
    const words = [fill(charts(locale, 'range.months'), { n: '3' }), fill(charts(locale, 'range.years'), { n: '1' }), charts(locale, 'range.all')]
    const chips = page.locator('[data-chart-ranges] a')
    expect(await chips.count()).toBeGreaterThan(0)
    for (const text of await chips.allTextContents()) expect(words.some((w) => text.trim().startsWith(w)), `range chip "${text}"`).toBe(true)
    // Exactly one is current, and it is a fill (aria-current), never a line under it.
    await expect(page.locator('[data-chart-ranges] a[aria-current="page"], [data-chart-ranges] a[aria-current="true"]')).toHaveCount(1)

    // The refused footer sentence is for refused readers only (critique 2 A1).
    await expect(page.getByText(msg(locale, 'index', 'public.never'))).toBeVisible()
    await expect(page.locator('[data-chart-access]')).toHaveCount(0)
    await closeClean(context, 'test 1')

    // Founder answer 1 (25 Sep 2026): a verified customer without a licence gets the same chart,
    // built for the `customer` audience, every published day.
    const nw = await seatContext(browser, U.northwindOwner)
    const nwPage = await nw.newPage()
    await open(nwPage, seriesPath(locale, SERIES_B))
    await expect(chartRoot(nwPage)).toHaveAttribute('data-audience', 'customer')
    await expect(chartRoot(nwPage)).toHaveAttribute('data-points', String(facts.days))
    await expect(nwPage.locator('[data-chart-access]')).toHaveCount(0)
    await closeClean(nw, 'test 1, verified customer')
  })

  test('2 · the fold: the headline, its change and the plot are in the first screen; the tab budget', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    for (const viewport of [DESKTOP, PHONE]) {
      const context = await seatContext(browser, LICENSEE, viewport)
      const page = await context.newPage()
      await open(page, seriesPath(locale, SERIES_B))
      const bottomOf = async (l: Locator) => {
        const b = await l.boundingBox()
        expect(b, 'element has a box').not.toBeNull()
        return b!.y + b!.height
      }
      const label = `${viewport.width}×${viewport.height}`
      expect(await bottomOf(page.locator('[data-figure="series:chart:headline"]')), `${label}: headline figure`).toBeLessThanOrEqual(viewport.height)
      expect(await bottomOf(page.locator('[data-chart-change] [data-direction]').first()), `${label}: the change badge`).toBeLessThanOrEqual(viewport.height)
      expect(await bottomOf(chartRoot(page).locator('svg[role="img"]').first()), `${label}: the bottom of the plot`).toBeLessThanOrEqual(viewport.height)

      if (viewport === DESKTOP) {
        /* The focus budget, counted: the mode link, the headline figure's provenance button and
           the method link inside its popover, the list-rate figure and its method link when line
           4 is drawn, the slider, one stop per range chip, and the fold. Lane B's count; the spec
           said 7 before a quiet figure's method link was counted. */
        const listRate = (await page.locator('[data-list-rate] [data-figure]').count()) > 0
        const chips = await page.locator('[data-chart-ranges] a').count()
        const budget = 1 + 2 + (listRate ? 2 : 0) + 1 + chips + 1
        await page.locator('[data-chart-mode-link="technical"]').focus()
        let stops = 1
        for (; stops <= 20; stops++) {
          const atFold = await page.evaluate(() => !!document.activeElement?.matches('[data-fold="chart-table"] > summary'))
          if (atFold) break
          await page.keyboard.press('Tab')
        }
        expect(stops, 'tab stops from the mode link to the table fold, both included').toBe(budget)
      }
      await closeClean(context, `test 2 at ${label}`)
    }
  })

  test('3 · the slider steps through published days by keyboard, and nothing on the page moves', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B))
    const s = slider(page)
    await expect(s).toHaveAttribute('role', 'slider')
    const max = Number(await s.getAttribute('aria-valuemax'))
    expect(max).toBeGreaterThan(4)
    await expect(s).toHaveAttribute('aria-valuenow', String(max)) // at rest: the latest day
    const plot = chartRoot(page).locator('svg[role="img"]').first()
    const topBefore = (await plot.boundingBox())!.y
    const resting = await s.getAttribute('aria-valuetext')

    // ← one published day back (the island may still be hydrating: retry the whole step).
    await expect(async () => {
      await s.focus()
      await page.keyboard.press('Escape')
      await page.keyboard.press('ArrowLeft')
      await expect(s).toHaveAttribute('aria-valuenow', String(max - 1), { timeout: 1_000 })
    }).toPass({ timeout: 20_000 })
    const stepped = (await s.getAttribute('aria-valuetext')) ?? ''
    expect(stepped).not.toBe(resting)
    // …and it names the day the table's second row names (newest first): its date, its value and its kind.
    const row = foldRows(page).nth(1)
    const [date, value, kind] = await row.locator('td').evaluateAll((tds) => tds.slice(0, 3).map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()))
    expect(stepped).toContain(date!)
    expect(stepped).toContain(kind!)
    const digits = value!.match(/[\d.,]+\d/)?.[0]
    expect(digits, 'the table cell prints a number').toBeTruthy()
    expect(stepped).toContain(digits!)

    await page.keyboard.press('Home')
    await expect(s).toHaveAttribute('aria-valuenow', '0')
    await page.keyboard.press('End')
    await expect(s).toHaveAttribute('aria-valuenow', String(max))
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Escape')
    await expect(s).toHaveAttribute('aria-valuenow', String(max))
    await expect(s).toHaveAttribute('aria-valuetext', resting ?? '')
    expect((await plot.boundingBox())!.y, 'the plot did not move while the headline changed').toBe(topBefore)
    await closeClean(context, 'test 3')
  })

  test('4 · the mode link opens Technical and the device remembers the CLICK, never a shared URL', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B))
    const simplePoints = await chartRoot(page).getAttribute('data-points')

    await page.locator('[data-chart-mode-link="technical"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}/series/${SERIES_B}` && u.searchParams.get('chart') === 'technical')
    await technicalReady(page)
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'technical')
    await expect(chartRoot(page)).toHaveAttribute('data-points', simplePoints ?? '')
    expect((await context.cookies()).find((c) => c.name === 'te-chart')?.value).toBe('technical')

    // The bare URL now opens Technical on this device.
    await open(page, seriesPath(locale, SERIES_B))
    await technicalReady(page)
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'technical')

    // "Simple chart", then the bare URL: Simple.
    await page.locator('[data-chart-header] [data-chart-mode-link="simple"]').click()
    await page.waitForURL((u) => u.searchParams.get('chart') === 'simple')
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'simple')
    await open(page, seriesPath(locale, SERIES_B))
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'simple')
    await closeClean(context, 'test 4, first device')

    // A fresh device following a shared Technical link: Technical for that page only.
    const fresh = await seatContext(browser, LICENSEE)
    const other = await fresh.newPage()
    await open(other, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(other)
    await open(other, seriesPath(locale, SERIES_B))
    await expect(chartRoot(other)).toHaveAttribute('data-mode', 'simple')
    expect((await fresh.cookies()).some((c) => c.name === 'te-chart'), 'landing never writes the mode cookie (C9)').toBe(false)
    await closeClean(fresh, 'test 4, fresh device')
  })

  test('5 · Technical owns the screen: the document does not scroll, the plot is tall', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    const { scroll, inner } = await page.evaluate(() => ({ scroll: document.scrollingElement!.scrollHeight, inner: window.innerHeight }))
    expect(scroll, 'the document is exactly the viewport (Shell fit)').toBe(inner)
    const plot = await page.locator('[data-chart-plot]').boundingBox()
    expect(plot?.height ?? 0).toBeGreaterThanOrEqual(520)
    // Round 4 · D8: the drawing rail and the panels' icon column start closed; Draw and Panels,
    // two toggles in the top bar, open them (and close them again).
    const ws = page.locator('[data-chart-workspace]')
    await expect(ws.locator('[data-chart-rail]')).toHaveCount(0)
    await expect(ws.locator('[role="tablist"]')).toHaveCount(0)
    const draw = ws.locator('[data-chart-topbar] [data-draw-toggle]')
    await draw.click()
    await expect(draw).toHaveAttribute('aria-pressed', 'true')
    await expect(ws.locator('[data-chart-rail]')).toBeVisible()
    const panels = ws.locator('[data-chart-topbar] [data-panels-toggle]')
    await panels.click()
    await expect(ws.locator('[role="tablist"]')).toBeVisible()
    await panels.click()
    await expect(ws.locator('[role="tablist"]')).toHaveCount(0)
    await closeClean(context, 'test 5')
  })

  test('6 · indicators name their period in the interval\'s unit; VWAP is not offered, and says why', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical&ind=sma.20'))
    await technicalReady(page)
    const name = charts(locale, 'ind.sma')
    const label = (periodKey: string) => fill(charts(locale, 'ind.label'), { name, period: fill(charts(locale, periodKey), { n: '20' }) })
    const row = page.locator('[data-legend-indicator]').first()
    // The label, or its warm-up form ("… · needs …") with no line drawn: both start with it.
    await expect(row).toContainText(label('ind.period.days'))

    const topbar = page.locator('[data-chart-topbar]')
    await topbar.getByRole('radio', { name: charts(locale, 'interval.week'), exact: true }).click()
    await expect(page.locator('[data-legend-indicator]').first()).toContainText(label('ind.period.weeks'))

    await topbar.getByRole('button', { name: charts(locale, 'indicators.open') }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByPlaceholder(charts(locale, 'indicators.search')).fill('VWAP')
    const notOffered = dialog.locator('[data-not-offered]')
    await expect(notOffered).toBeVisible()
    await expect(notOffered).toContainText('VWAP')
    const why = notOffered.getByRole('link', { name: new RegExp(escapeRe(charts(locale, 'indicators.notOfferedLink'))) })
    await expect(why).toHaveAttribute('href', new RegExp(`/${locale}/method#`))
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await closeClean(context, 'test 6')
  })

  test('7 · candles need a week; Day on candles falls back to a line — each with its notice', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    const topbar = page.locator('[data-chart-topbar]')
    const typeButton = (word: string) => topbar.getByRole('button', { name: `${charts(locale, 'type.label')}: ${word}`, exact: true })
    const radio = (iv: 'day' | 'week') => topbar.getByRole('radio', { name: charts(locale, `interval.${iv}`), exact: true })
    const live = page.locator('[data-chart-live]')

    await expect(radio('day')).toHaveAttribute('aria-checked', 'true')
    await typeButton(charts(locale, 'type.line')).click()
    await page.getByRole('menuitemradio', { name: new RegExp(`^\\s*${escapeRe(charts(locale, 'type.candles'))}`) }).click()
    await expect(typeButton(charts(locale, 'type.candles'))).toBeVisible()
    await expect(radio('week')).toHaveAttribute('aria-checked', 'true')
    await expect(live).toContainText(charts(locale, 'type.candlesNeedWeek'))
    await expect(page).toHaveURL(/[?&]type=candles/)

    await radio('day').click()
    await expect(typeButton(charts(locale, 'type.line'))).toBeVisible()
    await expect(radio('day')).toHaveAttribute('aria-checked', 'true')
    await expect(live).toContainText(charts(locale, 'type.dayNeedsLine'))
    await closeClean(context, 'test 7')
  })

  test('8 · keys typed into a note never reach the chart: "/" does not open Indicators, Backspace does not delete', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)

    // The rail starts closed (Round 4 · D8): Draw opens it. Then arm the text note (the Notes
    // group's own button names its current tool) and place it.
    await page.locator('[data-chart-topbar] [data-draw-toggle]').click()
    await expect(page.locator('[data-chart-rail]')).toBeVisible()
    await page.locator('[data-rail-group="notes"]').getByRole('button', { name: charts(locale, 'draw.note'), exact: true }).click()
    const plot = (await page.locator('[data-chart-plot]').boundingBox())!
    await page.mouse.click(plot.x + plot.width * 0.6, plot.y + plot.height * 0.5)
    const draft = page.locator('[data-note-draft] [data-note-input]')
    await expect(draft).toBeFocused()
    await page.keyboard.type('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(draft).toHaveValue('/')
    await page.keyboard.type('e2e')
    await page.keyboard.press('Enter')

    const bar = page.locator('[data-selection-bar]')
    await expect(bar).toHaveCount(1)
    const note = bar.locator('[data-note-input]')
    await note.focus()
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(bar, 'Backspace in the note edits the words, it does not delete the drawing').toHaveCount(1)
    await closeClean(context, 'test 8')
  })

  test('9 · full screen keeps the Indicators dialog visible and focused', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    const enter = page.getByRole('button', { name: charts(locale, 'toolbar.fullscreen'), exact: true })
    if ((await enter.count()) === 0) {
      info.annotations.push({ type: 'fullscreen', description: 'document.fullscreenEnabled is false in this browser: the control is not drawn, so there is nothing to test' })
      await closeClean(context, 'test 9')
      return
    }
    await enter.click()
    await page.waitForFunction(() => document.fullscreenElement !== null, undefined, { timeout: 10_000 })
    await page.locator('[data-chart-topbar]').getByRole('button', { name: charts(locale, 'indicators.open') }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'focus is inside the dialog').toBe(true)
    // Esc closes the dialog first; a browser may also take that Esc to leave full screen, and
    // then the dialog is closed with a second one. Either way: the dialog goes, then full screen.
    await page.keyboard.press('Escape')
    await expect
      .poll(async () => !(await dialog.isVisible()) || (await page.evaluate(() => document.fullscreenElement === null)), { timeout: 5_000 })
      .toBe(true)
    if (await dialog.isVisible()) await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    if (await page.evaluate(() => document.fullscreenElement !== null)) await page.keyboard.press('Escape')
    // Under automation the browser's own Esc may not reach full screen: the control leaves it.
    if (await page.evaluate(() => document.fullscreenElement !== null)) {
      await page.getByRole('button', { name: charts(locale, 'toolbar.exitFullscreen'), exact: true }).click()
    }
    await page.waitForFunction(() => document.fullscreenElement === null, undefined, { timeout: 10_000 })
    await closeClean(context, 'test 9')
  })

  test('10 · refused readers get today\'s page and no chart point; nobody outside the index gets a percentile or a party', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    // Founder answer 1: a verified customer is no longer refused. The refused are the signed-out
    // reader, te_staff (C10) and a provider (Q3) — each told who sees the chart, in one line.
    for (const [who, seat] of [['signed out', null], ['a desk seat', U.desk], ['a provider seat', U.azureAuthority]] as const) {
      const context = await seatContext(browser, seat)
      const page = await context.newPage()
      const flight = recordFlight(page)
      await open(page, seriesPath(locale, SERIES_B))
      await expect(page.locator(`[data-public-series="${SERIES_B}"]`)).toBeVisible()
      await expect(page.locator('[data-chart]')).toHaveCount(0)
      await expect(page.locator('[data-chart-mode-link]')).toHaveCount(0)
      // Exactly one access line, never "history is licensed".
      await expect(page.locator('[data-chart-access]')).toHaveCount(1)
      await expect(page.locator('[data-chart-access="customers_only"]')).toHaveText(msg(locale, 'charts', 'access.customersOnly'))
      await expect(page.getByText(msg(locale, 'index', 'public.historyLicensed'))).toHaveCount(0)
      // Today's page: the headline, its stamp and the sample line are all still there.
      await expect(page.locator('[data-figure="public/series:value"]')).toBeVisible()
      await expect(page.locator('[data-published-at] time')).toBeVisible()
      // Even a URL asking for Technical changes nothing.
      await open(page, seriesPath(locale, SERIES_B, 'chart=technical&range=all'))
      await expect(page.locator('[data-chart]')).toHaveCount(0)
      await flight.settle()
      expect(pointTraces(flight.bodies), `${who}: no chart point in what the server sent`).toEqual([])
      expect(keysIn(flight.bodies, NEVER_KEYS), `${who}: §7.2 keys`).toEqual([])
      await closeClean(context, `test 10, ${who}`)
    }

    // A licensee and a verified customer (Northwind, no licence — founder answer 1): points, and the
    // §7.2 keys stay out after a range click and after a compared series.
    for (const [who, seat] of [['licensee', LICENSEE], ['verified customer', U.northwindOwner]] as const) {
      const context = await seatContext(browser, seat)
      const page = await context.newPage()
      const flight = recordFlight(page)
      await open(page, seriesPath(locale, SERIES_B))
      const chips = page.locator('[data-chart-ranges] a:not([aria-current])')
      if ((await chips.count()) > 0) {
        await chips.first().click()
        await page.waitForURL((u) => u.searchParams.has('range'))
        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      }
      await open(page, seriesPath(locale, SERIES_B, `chart=technical&cmp=${SERIES_C}`))
      await technicalReady(page)
      await flight.settle()
      // The scanner is live: a Technical page sends points, so their shape and keys are there to find.
      expect(pointTraces(flight.bodies), `positive control: the ${who}'s Technical payload carries points`).toEqual(['{"t":…,"v":…}', 'mv', 'cp'])
      expect(keysIn(flight.bodies, NEVER_KEYS), `${who}: §7.2 keys`).toEqual([])
      await closeClean(context, `test 10, ${who}`)
    }
  })

  test('11 · no third-party request anywhere on the chart\'s path — and /method names the software with a plain, referrer-free link', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    // Every other test here ends in closeClean(), which asserts the same for its own context;
    // this one walks the whole path once — Simple, a range, Technical, a candle interval — and
    // the page that carries the engine's attribution instead of the chart (§1.6, §7.1).
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B))
    await open(page, seriesPath(locale, SERIES_B, 'range=1y'))
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical&type=candles&iv=w'))
    await technicalReady(page)
    // The candle legend's "Range of published days ↗" lands on a section /method renders.
    const range = page.locator('[data-legend-primary] a[href$="#candles-v0"]').first()
    await expect(range).toHaveAttribute('href', new RegExp(`^/${locale}/method#candles-v0$`))

    await open(page, `/${locale}/method#software`)
    await expect(page.locator('[id="candles-v0"]')).toBeAttached()
    const software = page.locator('[id="software"]')
    await expect(software).toBeVisible()
    for (const pkg of ['lightweight-charts', '@tradingview/lwc-plugin-hlc-area-series']) {
      const credit = software.locator(`[data-software="${pkg}"] a[href="https://www.tradingview.com/"]`)
      await expect(credit).toHaveCount(1)
      const rel = (await credit.getAttribute('rel')) ?? ''
      expect(rel.split(/\s+/)).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    }
    // The notice is its authors' English in both locales.
    await expect(software.locator('[lang="en"]').first()).toContainText('TradingView, Inc.')
    await closeClean(context, 'test 11')
  })

  test('12 · no console error or warning, and no page error, in either mode', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    const problems = consoleProblems(page)
    await open(page, seriesPath(locale, SERIES_B))
    await slider(page).focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Escape')
    await page.locator('[data-chart-mode-link="technical"]').click()
    await technicalReady(page)
    await page.mouse.move(700, 450)
    await page.locator('[data-chart-header] [data-chart-mode-link="simple"]').click()
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'simple')
    expect(problems).toEqual([])
    await closeClean(context, 'test 12')
  })

  test('13 · EN and TR print the same numbers: the Simple table, the ticks, the Technical legend', async ({ browser }) => {
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    const read = async (locale: Locale) => {
      await open(page, seriesPath(locale, SERIES_B))
      const table = await cellTexts(page.locator('[data-fold="chart-table"]'))
      const ticks = (await page.locator('[data-chart-ticks]').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim())
      await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
      await technicalReady(page)
      const legend = await cellTexts(page.locator('[data-legend-primary]').first())
      return { table, ticks, legend }
    }
    const en = await read('en')
    const tr = await read('tr')
    expect(en.table.length).toBeGreaterThan(5)
    expect(tr.table).toEqual(en.table)
    expect(tr.ticks).toEqual(en.ticks)
    expect(tr.legend).toEqual(en.legend)
    await closeClean(context, 'test 13')
  })

  test('14 · the tables: one row per published day in range, column provenance, amber only on transacted', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, DESKTOP)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B))
    // The fold holds exactly the days the slider walks: the range, one row per published day.
    const days = Number(await slider(page).getAttribute('aria-valuemax')) + 1
    expect(days).toBeGreaterThan(5)
    await expect(foldRows(page)).toHaveCount(days)
    const newest = (await foldRows(page).first().locator('td').first().textContent())?.trim()
    expect(await columnProvenanceFindings(page)).toEqual([])
    await expectAmberOnlyOnTransacted(page, 'simple table')

    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    // The icon column starts closed (Round 4 · D8): Panels opens it, then the Table tab.
    await expect(page.getByRole('tab', { name: charts(locale, 'panel.table'), exact: true })).toHaveCount(0)
    await page.locator('[data-chart-topbar] [data-panels-toggle]').click()
    await page.getByRole('tab', { name: charts(locale, 'panel.table'), exact: true }).first().click()
    const table = page.locator('[data-panel="table"] table').first()
    await expect(table).toBeVisible()
    await expect(table.locator('tbody tr').first().locator('td').first()).toHaveText(newest ?? '')
    expect(await columnProvenanceFindings(page)).toEqual([])
    await expectAmberOnlyOnTransacted(page, 'technical table')
    await closeClean(context, 'test 14')
  })

  test('15 · thin: two published days are a list and one sentence, with no mode link', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const facts = await factsOf(SERIES_C)
    expect(facts.days, 'Series C is thin on the seed').toBeLessThan(6)
    const context = await seatContext(browser, LICENSEE)
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_C))
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'thin')
    await expect(page.locator('[data-chart-thin] [data-chart-day]')).toHaveCount(facts.days)
    await expect(page.locator('[data-chart-thin]')).toContainText(fill(charts(locale, 'states.thin'), { n: '6', m: String(facts.days) }))
    await expect(page.locator('[data-chart-mode-link]')).toHaveCount(0)
    await expect(page.locator('[data-chart-ranges]')).toHaveCount(0)
    // Even asked for, Technical is not offered below six days (C11).
    await open(page, seriesPath(locale, SERIES_C, 'chart=technical'))
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'thin')
    await expect(page.locator('[data-engine="lwc"]')).toHaveCount(0)
    await closeClean(context, 'test 15')
  })

  test('16 · the Index page: Simple with the band by default; Technical alone, with no market, list rate or image', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, U.indexAdmin, DESKTOP)
    const page = await context.newPage()
    await open(page, indexSeriesPath(locale, SERIES_B))
    const root = chartRoot(page)
    await expect(root).toHaveAttribute('data-mode', 'simple')
    await expect(root).toHaveAttribute('data-band', '')
    await expect(root).toHaveAttribute('data-audience', 'index')
    // Round 4 · Part 2 (#65): the two-step compute-then-publish act is one "Publish today's
    // calculation" form in the page header; Simple mode draws it, Technical draws no form at all.
    await expect(page.locator('[data-page-header] [data-page-actions] [data-index-form="publish"]').first()).toBeAttached()

    const flight = recordFlight(page)
    await page.locator('[data-chart-mode-link="technical"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}/index/series/${SERIES_B}` && u.searchParams.get('chart') === 'technical')
    await technicalReady(page)
    // The header row and the workspace ALONE: no compute, publish or restore form under it.
    await expect(page.locator('[data-index-form]')).toHaveCount(0)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.getByRole('button', { name: charts(locale, 'toolbar.snapshot'), exact: true })).toHaveCount(0)
    const { scroll, inner } = await page.evaluate(() => ({ scroll: document.scrollingElement!.scrollHeight, inner: window.innerHeight }))
    expect(scroll).toBe(inner)
    /* The click's flight is a soft navigation, and Chromium does not always keep its RSC body
       for the protocol to read: the final gate's tr run got "No data found for resource with
       given identifier" and recorded nothing, so the scan below had no body to find the band in.
       The same page loaded as a document carries the same server props inline and is always
       readable, so it is recorded too, and every assertion below reads BOTH: the negatives can
       never pass on an empty recording, because the positive control reads the same bodies. */
    await open(page, indexSeriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    await flight.settle()
    const all = flight.bodies.join('\n')
    expect(all, 'no list-rate payload behind the barrier').not.toContain('ref.list_rate')
    expect(all, 'no market payload behind the barrier').not.toContain('market.activity.count')
    // Positive control for test 10's scan: the index audience's band IS in this payload.
    expect(keysIn(flight.bodies, ['lo', 'hi'])).toEqual(['lo', 'hi'])

    // The device's memory never opens the console in Technical: its forms come first.
    await open(page, indexSeriesPath(locale, SERIES_B))
    await expect(chartRoot(page)).toHaveAttribute('data-mode', 'simple')
    await closeClean(context, 'test 16')
  })

  test('17 · phone: a readable Simple plot, reachable ranges; Technical reflows at 390 and 320', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await seatContext(browser, LICENSEE, PHONE)
    const page = await context.newPage()
    const noSideways = async (label: string) => {
      const { scroll, inner } = await page.evaluate(() => ({ scroll: document.scrollingElement!.scrollWidth, inner: window.innerWidth }))
      expect(scroll, `${label}: nothing scrolls sideways`).toBeLessThanOrEqual(inner)
    }
    await open(page, seriesPath(locale, SERIES_B))
    const svg = chartRoot(page).locator('svg[role="img"]').first()
    expect((await svg.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(180)
    const tickPx = await page.locator('[data-chart-ticks]').first().evaluate((el) => {
      const probe = el.querySelector('span, text, div') ?? el
      return parseFloat(getComputedStyle(probe).fontSize)
    })
    expect(tickPx).toBeGreaterThanOrEqual(11)
    const boxes = (await page.locator('[data-chart-ranges] a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()))) as DOMRect[]
    for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(24)
    for (let i = 1; i < boxes.length; i++) if (Math.abs(boxes[i]!.top - boxes[i - 1]!.top) < 1) expect(boxes[i]!.left - boxes[i - 1]!.right).toBeGreaterThanOrEqual(8)
    await noSideways('Simple at 390')

    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    const topbar = page.locator('[data-chart-topbar]')
    await expect(topbar.locator('[data-chart-mode-link="simple"]')).toBeVisible()
    await expect(topbar.getByRole('radio', { name: charts(locale, 'interval.week'), exact: true })).toBeHidden()
    await expect(page.getByRole('tab', { name: charts(locale, 'panel.data'), exact: true })).toHaveCount(0)
    await topbar.getByRole('button', { name: charts(locale, 'toolbar.more'), exact: true }).click()
    // Exact: in Turkish "Çiz" (Draw) is also the start of "Çizgi" (Line).
    await page.getByRole('menuitem', { name: charts(locale, 'draw.open'), exact: true }).click()
    await expect(page.locator('[data-draw-sheet]')).toBeVisible()
    await page.keyboard.press('Escape')
    await noSideways('Technical at 390')

    await page.setViewportSize(NARROW)
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    await expect(topbar.getByRole('button', { name: new RegExp(`^${escapeRe(charts(locale, 'type.label'))}:`) })).toBeHidden()
    await noSideways('Technical at 320')
    await closeClean(context, 'test 17')
  })

  test('18 · the engine is only ever downloaded for Technical', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const scripts = async (path: string, technical: boolean): Promise<string[]> => {
      const context = await seatContext(browser, LICENSEE, DESKTOP)
      const page = await context.newPage()
      const bodies: Promise<string>[] = []
      page.on('response', (r) => {
        if (/javascript/.test(r.headers()['content-type'] ?? '')) bodies.push(r.text().catch(() => ''))
      })
      await open(page, path)
      if (technical) await technicalReady(page)
      const out = await Promise.all(bodies)
      await closeClean(context, `test 18 ${path}`)
      return out
    }
    const simple = await scripts(seriesPath(locale, SERIES_B, 'chart=simple'), false)
    expect(simple.length).toBeGreaterThan(0)
    expect(simple.filter((b) => b.includes('attributionLogo')), 'no engine code on a Simple page').toHaveLength(0)
    const technical = await scripts(seriesPath(locale, SERIES_B, 'chart=technical'), true)
    expect(technical.some((b) => b.includes('attributionLogo')), 'the engine chunk arrives with Technical').toBe(true)
  })

  test('19 · Save and Copy image: a licensee has them; a verified customer, the regulator and the index admin do not', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const save = charts(locale, 'toolbar.snapshot')
    const copy = charts(locale, 'toolbar.copyImage')
    const menuHas = async (page: Page, word: string) => {
      await page.locator('[data-chart-topbar]').getByRole('button', { name: charts(locale, 'toolbar.more'), exact: true }).click()
      const menu = page.getByRole('menu').first()
      await expect(menu).toBeVisible()
      // "Copy link" is always there: the menu has rendered its items before they are counted.
      await expect(menu.getByRole('menuitem', { name: charts(locale, 'toolbar.copyLink'), exact: true })).toBeVisible()
      const n = await menu.getByRole('menuitem', { name: word, exact: true }).count()
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      return n > 0
    }

    const context = await seatContext(browser, LICENSEE, DESKTOP)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(baseURL()).origin }).catch(() => {})
    const page = await context.newPage()
    await open(page, seriesPath(locale, SERIES_B, 'chart=technical'))
    await technicalReady(page)
    const download = page.waitForEvent('download', { timeout: 15_000 })
    await page.locator('[data-chart-topbar]').getByRole('button', { name: save, exact: true }).click()
    expect((await download).suggestedFilename()).toMatch(/\.png$/)
    expect(await menuHas(page, copy)).toBe(true)
    await page.locator('[data-chart-topbar]').getByRole('button', { name: charts(locale, 'toolbar.more'), exact: true }).click()
    await page.getByRole('menu').first().getByRole('menuitem', { name: copy, exact: true }).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await closeClean(context, 'test 19, licensee (with Save and Copy image)')

    for (const [who, seat, path] of [
      // Q-F7: the stamped image is what a licence still sells on screen.
      ['a verified customer without a licence', U.northwindOwner, seriesPath(locale, SERIES_B, 'chart=technical')],
      ['the regulator', U.regulator, seriesPath(locale, SERIES_B, 'chart=technical')],
      ['the index admin', U.indexAdmin, indexSeriesPath(locale, SERIES_B, 'chart=technical')],
    ] as const) {
      const ctx = await seatContext(browser, seat, DESKTOP)
      const p = await ctx.newPage()
      await open(p, path)
      await technicalReady(p)
      await expect(p.getByRole('button', { name: save, exact: true }), `${who}: no Save image`).toHaveCount(0)
      expect(await menuHas(p, copy), `${who}: no Copy image`).toBe(false)
      expect(await menuHas(p, save), `${who}: no Save image in ⋯`).toBe(false)
      await closeClean(ctx, `test 19, ${who}`)
    }
  })
  /* 20 · CHARTS REACHABLE IN TWO CLICKS (Round 3 · Stage 2, 9 Oct 2026; founder: "charts reachable
     in ≤2 clicks"). Every verified seat has Prices in its one menu (lib/nav/customer.ts) and every
     row there opens its series: menu → Prices → the first row → the chart. The demo seller (no
     capacity region of its own before Stage 3, so no "Price chart →" on the Market) and the demo
     buyer, on the demo set's seats. A stranger reaches the same table and is told, in one line, who sees
     the chart. */
  test('20 · charts are two clicks from the menu: Prices → a row → the chart; a stranger is told who sees it', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    /* The demo set's seller (Northwind's Trader), its buyer (Anadolu Enerji's) — and "Just me"
       (Bosphorus): Prices is in every experience's menu (lib/nav/customer.ts). */
    for (const [who, seat] of [['the demo seller', U.northwindTrader], ['the demo buyer', U.anadoluEnerjiBuyer], ['a one-person company', U.bosphorusOwner]] as const) {
      const context = await seatContext(browser, seat)
      const page = await context.newPage()
      await open(page, `/${locale}`)
      const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
      await menu.getByRole('link', { name: msg(locale, 'nav', 'customer.prices'), exact: true }).click()
      await page.waitForURL(new RegExp(`/${locale}/series/?$`))
      await expect(page.locator('[data-template="table"][data-prices-access="ok"]'), `${who}: Prices, entitled`).toBeVisible()
      await page.locator('[data-row-link]').first().click()
      await page.waitForURL(new RegExp(`/${locale}/series/[^/?]+`))
      await expect(page.locator('[data-chart]').first(), `${who}: the chart, two clicks from the menu`).toBeVisible()
      await closeClean(context, `test 20, ${who}`)
    }

    /* A personal account reads Home · Market · Prices · Spend: Prices opens the same table; until
       her identity is checked it says so in exactly one line (lib/charts/entitlement.ts). */
    {
      const context = await seatContext(browser, U.personalOwner)
      const page = await context.newPage()
      await open(page, `/${locale}`)
      const menu = page.getByRole('navigation', { name: msg(locale, 'common', 'shell.menu'), exact: true })
      await menu.getByRole('link', { name: msg(locale, 'nav', 'customer.prices'), exact: true }).click()
      await page.waitForURL(new RegExp(`/${locale}/series/?$`))
      const table = page.locator('[data-template="table"][data-prices-access]')
      await expect(table).toBeVisible()
      await expect(page.locator('[data-row-link]').first()).toBeVisible()
      if ((await table.getAttribute('data-prices-access')) !== 'ok') await expect(page.locator('[data-prices-access-line]')).toHaveCount(1)
      await closeClean(context, 'test 20, a personal account')
    }

    const context = await seatContext(browser, null)
    const page = await context.newPage()
    await open(page, `/${locale}/series`)
    await expect(page.locator('[data-prices-access="customers_only"]')).toBeVisible()
    await expect(page.locator('[data-prices-access-line]')).toHaveCount(1)
    await expect(page.locator('[data-prices-access-line]')).toHaveText(msg(locale, 'charts', 'access.customersOnly'))
    await expect(page.locator('[data-row-link]').first()).toBeVisible()
    await closeClean(context, 'test 20, signed out')
  })
})
