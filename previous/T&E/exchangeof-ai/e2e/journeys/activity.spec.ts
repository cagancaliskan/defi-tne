/* THE WEEKLY ACTIVITY SHEET, END TO END, ON THE SEED IT HAS (plan v4.2 §9.3; v4.3 CHART lane,
   23 Sep 2026; SECURITY-R1 SEC-021; rewritten at the Round 3 gate fixes, 10 Oct 2026, lane B).

   `?i=<instrument>&sheet=activity` — the one sheet with no id — reads its own data: the weekly
   counts (`market.v_weekly_activity`), the k-anonymous values, the list rate and the published
   reference. 21st.dev #29474 (components/ui/stacked-activity.tsx, in the house wrapper
   components/app/activity-chart.tsx) draws the weeks only when some week has a count to show.

   THE SEED IT HAS. Round 3's demo set (8 organisations) drives one transfer, to `matched`
   (db/seed/transfers.ts `try-match`): nothing executes on azure_foundry, so the view holds no
   week in the range, and the sheet says so in one sentence — `market-common.chart.empty`
   ("No transfer was executed on {provider} in this range.", `[data-activity-empty]`). If a
   seed executes a thin week there, the view holds it with its count withheld (0045: fewer than
   five sellers) and the sheet says THAT instead — `activity.allWithheld`
   (`[data-activity-withheld]`), never "no transfer was executed", which would then be false.
   Which of the two the page must say is read from the view as the superuser, never from the
   page it checks (`expectedState`); a seed with a week to SHOW fails the precondition, since
   this file proves the sentence, not the chart.

   What this file proves, on either sentence:
     · the sentence, and no chart (`[data-activity-chart]`), no table (`[data-activity-table]`),
       no money zero and no bare digit in the sheet; Escape closes it and the URL loses
       `sheet=activity`; no console error;
     · the range chips inside the sheet (words since Round 4: Quarter · Half year · Year) move the
       range and keep the sheet open, the current one a solid fill and `aria-current`;
     · the sentence is each locale's own, and the sheet's figure strings agree in /en and /tr;
     · the header: how it trades and the provider's consent rule; the reference is never a
       last price;
     · at 390 the sheet does not make the document scroll sideways.

   THE WITHHELD WEEK IS COVERED BELOW THE PAGE. A week whose count the k-rule withholds (SEC-021,
   0045) — the rows there, the number not, for every reader alike — is pinned by the db tests
   (tests/db/market-instruments.test.ts: the view read as every tenant and as none, and
   `weeklyActivity`), and a withheld week beside shown ones (a gap in the bars, "withheld" in
   words in the legend, the table and the screen-reader list) by
   tests/unit/queries/market/activity-weeks.test.ts. The seed has neither to show here.

   The route sweep's `#sheet:activity` VARIANTS row (e2e/routes.ts) is the orchestrator's.

   WAVE 2 (W2-L5; BUILD-SPEC §3.5, §3.10; DESIGN-DIRECTION AM-W2-13). The Market page has no
   chart region: the sheet is opened by its URL. Its title is the instrument's name; its header
   says, in order, how the instrument trades, the provider's consent rule, the list rate, and the
   published reference — a reference, NEVER called a last price. The ranges are sentence-case
   tabs (a solid fill for the current one). */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { epoch, WALKTHROUGH } from '../../db/seed/scenario'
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
/** The fold gate's sizes. */
const DESKTOP = { width: 1440, height: 810 }
const PHONE = { width: 390, height: 760 }
/** azure_ptu → azure_foundry: on the Round 3 demo set it executes nothing in the range (the header). */
const INSTRUMENT = 'azure_ptu'

const market = (q: Record<string, string>) => withQuery(routes.market.root, q)

/** Any money figure fmt-v0 prints for a zero — what a withheld value must never become. */
const ZERO_MONEY = /\$0\.00|TRY 0\.00/

/** A message as a pattern, any ICU `{placeholder}` matching whatever the page put there. */
function copy(locale: Locale, path: string): RegExp {
  const text = msg(locale, 'market-common', path)
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(escaped.replace(/\\\{[A-Za-z0-9_]+\\\}/g, '.+?'))
}

async function seat(browser: Browser, viewport: { width: number; height: number }): Promise<BrowserContext> {
  return browser.newContext({ storageState: await storageStateFor(U.northwindTrader, { verify: true }), viewport })
}

async function open(page: Page, locale: Locale, path: string): Promise<void> {
  const res = await page.goto(`/${locale}${path}`)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

/** Console errors and uncaught page errors, collected for the whole test. */
function consoleErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

/** The weekly counts `market.v_weekly_activity` holds for the instrument's provider over the
 *  last `weeks` ISO weeks ending in the business clock's week: how many rows, how many withheld
 *  (NULL, 0045), how many shown above zero. Read as the superuser, like `seedValues`. */
async function seedCounts(weeks: number): Promise<{ rows: number; withheld: number; shown: number }> {
  const epochIso = epoch().toISOString()
  return readDb(async (sql) => {
    const [row] = await sql<{ rows: number; withheld: number; shown: number }[]>`
      WITH now_at AS (SELECT coalesce((SELECT o.now_at FROM ops.clock_override o LIMIT 1), ${epochIso}::timestamptz) AS t),
           week AS (SELECT date_trunc('week', (SELECT t FROM now_at))::date AS monday)
      SELECT count(*)::int AS rows,
             count(*) FILTER (WHERE a.slices_executed IS NULL)::int AS withheld,
             count(*) FILTER (WHERE a.slices_executed > 0)::int AS shown
        FROM market.v_weekly_activity a
       WHERE a.provider = (SELECT r.provider FROM market.instrument_rule r WHERE r.instrument = ${INSTRUMENT}::market.instrument_kind LIMIT 1)
         AND a.week_start BETWEEN (SELECT monday FROM week) - ${(weeks - 1) * 7}::int AND (SELECT monday FROM week)`
    return { rows: row?.rows ?? 0, withheld: row?.withheld ?? 0, shown: row?.shown ?? 0 }
  })
}

/** The value rows `market.v_weekly_value` holds for the instrument's provider over the default
 *  range (12 ISO weeks ending in the business clock's week), and how many are withheld. Read
 *  as the superuser — the expectation does not come from the page it is checked against (the
 *  window is viewport.spec.ts `chartExpected`'s). */
async function seedValues(): Promise<{ rows: number; withheld: number }> {
  const epochIso = epoch().toISOString()
  return readDb(async (sql) => {
    const [row] = await sql<{ rows: number; withheld: number }[]>`
      WITH now_at AS (SELECT coalesce((SELECT o.now_at FROM ops.clock_override o LIMIT 1), ${epochIso}::timestamptz) AS t),
           week AS (SELECT date_trunc('week', (SELECT t FROM now_at))::date AS monday)
      SELECT count(*)::int AS rows, count(*) FILTER (WHERE v.withheld)::int AS withheld
        FROM market.v_weekly_value v
       WHERE v.provider = (SELECT r.provider FROM market.instrument_rule r WHERE r.instrument = ${INSTRUMENT}::market.instrument_kind LIMIT 1)
         AND v.week_start BETWEEN (SELECT monday FROM week) - 77 AND (SELECT monday FROM week)`
    return { rows: row?.rows ?? 0, withheld: row?.withheld ?? 0 }
  })
}

/** The figure family's strings inside the open dialog, in document order: <FigureCell> faces,
 *  <Stamp> (`<time>`) and <Rate>/<Money> (`.tabular-nums`) — only strings with a digit, every
 *  one of them formatted by fmt-v0. */
async function dialogFigureStrings(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('[role="dialog"] [data-figure-cell] > span:first-child, [role="dialog"] time, [role="dialog"] .tabular-nums'))
      .map((e) => (e.firstChild?.textContent ?? e.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter((t) => /\d/.test(t)),
  )
}

type SheetState = 'empty' | 'withheld'

/** What the sheet must say over the last `weeks` ISO weeks, from the view (never the page):
 *  no week held → the empty sentence; weeks held, none with a count to show → the withheld
 *  sentence. A week to show fails here: this file proves the sentence, not the chart. */
async function expectedState(weeks: number): Promise<SheetState> {
  const counts = await seedCounts(weeks)
  expect(counts.shown, `no week of the ${weeks}-week range has a count to show (the seed executes nothing visible on azure_foundry)`).toBe(0)
  return counts.rows === 0 ? 'empty' : 'withheld'
}

/** The sentence's own words, each locale's: `{provider}` is the instrument's name, as the sheet
 *  prints it (lib/ui/labels.ts `instrumentLabel`). */
function sentence(locale: Locale, state: SheetState): string {
  return state === 'empty'
    ? msg(locale, 'market-common', 'chart.empty').replace('{provider}', msg(locale, 'market-common', `instrument.${INSTRUMENT}`))
    : msg(locale, 'market-common', 'activity.allWithheld')
}

/** The sentence's element: `[data-activity-empty]` or `[data-activity-withheld]`. */
const SENTENCE: Record<SheetState, string> = { empty: '[data-activity-empty]', withheld: '[data-activity-withheld]' }

test.describe('the weekly activity sheet — on the seed it has, one sentence and no chart', () => {
  test.describe.configure({ timeout: 180_000 })

  test('the precondition: no week of the default range has a count to show, and no value either', async () => {
    const state = await expectedState(12)
    const counts = await seedCounts(12)
    if (state === 'empty') expect(counts.rows, 'the view holds no azure_foundry week in the default range').toBe(0)
    else expect(counts.withheld, 'every week it holds has its count withheld (fewer than five sellers a week, 0045)').toBe(counts.rows)
    const values = await seedValues()
    expect(values.withheld, 'and every weekly value it holds is withheld').toBe(values.rows)
  })

  test('?sheet=activity says so in one sentence — no chart, no table, no zero; Escape closes it', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const state = await expectedState(12)
    const ctx = await seat(browser, DESKTOP)
    const page = await ctx.newPage()
    const errors = consoleErrors(page)
    await open(page, locale, market({ i: INSTRUMENT, sheet: 'activity' }))

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-route-sheet="activity"]')).toBeVisible()
    // The title is the instrument's name (the record the sheet is about).
    await expect(dialog.getByRole('heading', { name: msg(locale, 'market-common', `instrument.${INSTRUMENT}`) })).toBeVisible()

    await expect(dialog.locator(SENTENCE[state]), 'the one sentence').toHaveText(sentence(locale, state))
    await expect(dialog.locator(SENTENCE[state === 'empty' ? 'withheld' : 'empty']), 'and never the other one').toHaveCount(0)
    await expect(dialog.locator('[data-activity-chart]'), 'no empty chart').toHaveCount(0)
    await expect(dialog.locator('[data-activity-table]'), 'no table of empty or withheld rows').toHaveCount(0)
    if (state === 'withheld') await expect(dialog, 'never "No transfer was executed" — that would be false').not.toContainText(copy(locale, 'chart.empty'))
    expect(await dialog.innerText(), 'no money zero anywhere in the sheet').not.toMatch(ZERO_MONEY)
    expect(await bareDigits(page), 'no bare digit in the sheet').toEqual([])

    // Escape closes, and the URL loses the sheet.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/[?&]sheet=/)
    expect(errors.filter((e) => !/favicon/.test(e)), 'no console error on the whole round').toEqual([])
    await ctx.close()
  })

  test('the range chips inside the sheet move the range and keep the sheet open', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const state = await expectedState(26)
    const ctx = await seat(browser, DESKTOP)
    const page = await ctx.newPage()
    await open(page, locale, market({ i: INSTRUMENT, sheet: 'activity' }))

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    const ranges = dialog.getByRole('navigation', { name: msg(locale, 'market-common', 'chart.ranges.label') })
    // Round 4 (S05): the ranges are words — "Quarter · Half year · Year" — and no tab carries a number.
    expect((await ranges.innerText()).trim()).not.toMatch(/\d/)
    const half = msg(locale, 'market-common', 'chart.ranges.halfYear')
    await ranges.getByRole('link', { name: half, exact: true }).click()
    await expect(page).toHaveURL(/[?&]range=26w(&|$)/)
    await expect(page).toHaveURL(/[?&]sheet=activity(&|$)/)
    // The current range is a solid fill and `aria-current`, never a line under it.
    await expect(ranges.locator('a[aria-current="page"]')).toHaveCount(1)
    await expect(ranges.locator('a[aria-current="page"]')).toHaveText(half)
    await expect(page.locator('[data-activity-sheet]')).toHaveAttribute('data-range', '26w')
    await expect(dialog.locator(SENTENCE[state]), 'still the one sentence, for the new range').toHaveText(sentence(locale, state))
    await expect(dialog.locator('[data-activity-chart]')).toHaveCount(0)
    await ctx.close()
  })

  test('the sentence is each locale\'s own, and the sheet prints the same figure strings in /en and /tr', async ({ browser }) => {
    const state = await expectedState(12)
    const ctx = await seat(browser, DESKTOP)
    const page = await ctx.newPage()
    const read = async (l: Locale) => {
      await open(page, l, market({ i: INSTRUMENT, sheet: 'activity' }))
      await expect(page.locator('[data-activity-sheet]')).toBeVisible({ timeout: 20_000 })
      await expect(page.locator(SENTENCE[state])).toHaveText(sentence(l, state))
      return dialogFigureStrings(page)
    }
    expect(sentence('tr', state), 'the Turkish sentence is not the English one').not.toBe(sentence('en', state))
    const en = await read('en')
    expect(await read('tr'), 'the same number strings in both locales').toEqual(en)
    await ctx.close()
  })

  test('the header says how it trades and the provider\'s consent rule; the reference is never a last price', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const rule = await readDb(async (sql) => (await sql<{ mode: string; consent: string }[]>`
      SELECT price_mode::text AS mode, consent_status::text AS consent FROM market.instrument_rule
       WHERE instrument = ${INSTRUMENT}::market.instrument_kind AND effective_to IS NULL LIMIT 1`)[0])
    expect(rule, 'the instrument has a rule in force').toBeTruthy()
    const ctx = await seat(browser, DESKTOP)
    const page = await ctx.newPage()
    await open(page, locale, market({ i: INSTRUMENT, sheet: 'activity' }))
    const dialog = page.getByRole('dialog')
    await expect(dialog.locator('[data-activity-facts]')).toBeVisible({ timeout: 20_000 })
    await expect(dialog.locator(`[data-activity-how="${rule!.mode}"]`)).toHaveText(msg(locale, 'market-buyer', `activitySheet.how.${rule!.mode}`))
    await expect(dialog.locator(`[data-activity-consent="${rule!.consent}"]`)).toHaveText(msg(locale, 'market-buyer', `activitySheet.consent.${rule!.consent}`))
    await expect(dialog, 'the published reference is never called a last price').not.toContainText(/last price|son fiyat/i)
    if ((await dialog.locator('[data-activity-reference]').count()) > 0) {
      await expect(dialog.locator('[data-activity-reference]')).toContainText(msg(locale, 'market-buyer', 'activitySheet.reference'))
    }
    // One instrument, one series: never the provider's identity hue on the bars (AM-W2-13).
    await expect(dialog.locator('[data-activity-chart] [style*="--identity"]')).toHaveCount(0)
    await ctx.close()
  })

  test('at 390 the sheet does not scroll the document sideways', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, PHONE)
    const page = await ctx.newPage()
    const errors = consoleErrors(page)
    const state = await expectedState(12)
    await open(page, locale, market({ i: INSTRUMENT, sheet: 'activity' }))

    await expect(page.locator(SENTENCE[state])).toBeVisible({ timeout: 20_000 })
    const m = await page.evaluate(() => ({
      vw: window.innerWidth,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    }))
    expect(Math.max(0, m.scrollWidth - m.vw), 'nothing scrolls the document sideways').toBeLessThanOrEqual(1)
    expect(errors.filter((e) => !/favicon/.test(e)), 'no console error').toEqual([])
    await ctx.close()
  })
})
