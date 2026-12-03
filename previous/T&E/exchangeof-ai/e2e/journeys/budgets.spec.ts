/* THE BUDGET GATE — Wave 7, "hold the line" (26 Sep 2026; w7-hold-line.md §5, BUILD-SPEC-W3-7 §7).

   The plan's §10 budgets, turned into a check that fails when a page grows back. Every row of
   e2e/budgets.ts is opened as each seat that acts on it (signed in through the repo's own door,
   never a seat switch), at 1440×810 and at 390×760, light, rail open, in this project's locale,
   and measured by e2e/fixtures/measure.ts inside `<main>` or the open sheet:

     · controls, filled buttons, chips, number boxes, charts, figures, prose words, columns and rows
       against the row's template (T1–T6, document, examiner) and its own contract numbers;
     · the fold: the thing the page is for sits on the first screen (at 390, above the bottom bar);
     · on every template: no sideways scroll, one tab level with no counts, one sheet at a time, no
       breadcrumb, no uppercase, no monospace on figures, chips, tabs, headings or labels, nothing
       under 12 px, no empty table, no code on screen (examiner and document exempt), and a single
       series painted grey or amber;
     · the menu as drawn: ≤ 5 entries for a customer, ≤ 6 for staff, no group heading, a bottom bar
       of ≤ 5 with one current when it is drawn — only on a page a menu entry owns (D1, Round 4) —
       and a back link at 390 where it is not ("a dead end"), and on a menu root the lit entry
       reads what the h1 reads;
     · the shell's chrome stays out of <main> ("the shell chrome is inside <main>");
     · the words a seat must never meet (§7.4): "demo" and "Friday" for everyone, "officer" for a
       one-person or personal account, "company" / "organisation" for a personal account.

   Then, in English at 1440 as each page's primary seat, the whole-app totals — controls and words
   on first screens, chips on pages — against `TOTALS.ceilings`, printing "lower the ceiling to N"
   when a run comes in under 90 % of one. A ceiling is never raised.

   ONE TEST PER LOCALE, SOFT EXPECTS. One row that breaks its budget reports every rule it breaks
   and the sweep goes on; the test fails at the end. (A test per row would restart the worker on the
   first failure and re-run the reset below each time.)

   THE DATABASE. The rows are measured on the canonical walkthrough seed: the reset runs in
   `beforeAll` (skipped under E2E_SKIP_RESET), as full-lifecycle.spec.ts does. Nothing is written
   except the personal seat (e2e/fixtures/personal.ts `createPersonal`), removed in `afterAll`.
   Nothing else may touch Postgres while this runs.

   A ROW THE SEED CANNOT OPEN. A row whose path takes an id the gate seed does not hold finds
   "cannot be measured", and that fails in both modes — unless a `BUDGET_DEBT` row of the
   `unmeasured` kind names the row and seat (and, in its `why`, the missing seed row). Then the
   finding is held: printed in the table as held, never asserted, in both modes. An unmeasured row
   is never measured, so it is never stale; it is deleted by hand when the seed gains the row.

   KNOBS.
     BUDGETS_REPORT=1   assert only "measuring air", "cannot be measured" (unless held, above) and
                        the self-test; print the table and write e2e/.budgets/<locale>.json (W7's
                        first run, and every founder stop);
     BUDGETS_ONLY=P10,S01   narrow a local run to those row ids (or keys). CI runs them all.

   Written at W7-L2; the closing gate runs it first in report mode (w7-hold-line.md §18). */
import { expect, test, type Browser, type BrowserContext } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SystemClock } from '../../lib/clock'
import {
  budgetOf,
  debtFor,
  PAGE_BUDGETS,
  RATCHET_HINT,
  scopeOf,
  screenWords,
  seatCode,
  seatEmail,
  seatQuery,
  selectedRows,
  specOf,
  TEMPLATE_BUDGETS,
  TOTALS,
  type PageBudget,
  type SeatCode,
  type TotalKey,
} from '../budgets'
import { baseURL, storageStateFor } from '../fixtures/auth'
import { resetWalkthroughDatabase } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import {
  FIXTURE_CHROME_HTML,
  FIXTURE_DELTA_EXPECT,
  FIXTURE_DELTA_HTML,
  FIXTURE_EXPECT,
  FIXTURE_EXPECT_TABLE,
  FIXTURE_HTML,
  findings,
  measure,
  SIZES,
  type Metrics,
  type Size,
} from '../fixtures/measure'
import { resolvePath } from '../fixtures/params'
import { createPersonal, removePersonal } from '../fixtures/personal'

isolateJourney(test)

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const REPORT = !!process.env.BUDGETS_REPORT
const ORDER: readonly Size[] = ['1440', '390']

/** `path` with `q` merged into its query (a row's own query, a seat's instrument). */
function withParams(path: string, q: Record<string, string>): string {
  if (Object.keys(q).length === 0) return path
  const u = new URL(path, 'http://budgets.invalid')
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v)
  return `${u.pathname}${u.search}`
}

/** A fresh context per measurement: a staff session ends after 30 idle minutes (SEC-035), and a
 *  sweep this long outlives that, so the stored session is re-checked every time. */
async function contextFor(browser: Browser, email: string | null, size: Size): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    ...(email ? { storageState: await storageStateFor(email, { verify: true }) } : {}),
    viewport: SIZES[size],
    colorScheme: 'light',
  })
  await ctx.addCookies([
    { name: 'sidebar_state', value: 'true', url: baseURL() },
    { name: 'te-theme', value: 'light', url: baseURL() },
  ])
  return ctx
}

/** `held`: the BUDGET_DEBT row (kind `unmeasured`) that holds this seat's "cannot be measured". */
type Measured = { id: string; key: string; seat: SeatCode; size: Size; path: string; findings: string[]; metrics: Metrics | null; held?: string }

test.describe('the measure is live', () => {
  test('FIXTURE_HTML gives the pinned numbers, and a page with no name and no marker is air', async ({ page }) => {
    await page.setViewportSize(SIZES['1440'])
    await page.setContent(FIXTURE_HTML)
    const flow = await measure(page, { scope: 'main', template: 'flow', legalExcluded: true, codes: true, words: [] })
    const pinned: Record<string, unknown> = Object.fromEntries(Object.keys(FIXTURE_EXPECT).map((k) => [k, flow[k as keyof Metrics]]))
    pinned.menu = { entries: flow.menu.entries, headings: flow.menu.headings, activeLabel: flow.menu.activeLabel }
    expect(pinned, 'every selector the measure leans on still finds what the fixture holds').toEqual(FIXTURE_EXPECT)
    const table = await measure(page, { scope: 'main', template: 'table', legalExcluded: false, codes: true, words: [] })
    expect(table.controls, 'outside T3/T4 the legal act\'s controls count').toBe(FIXTURE_EXPECT_TABLE.controls)
    const banned = await measure(page, { scope: 'main', template: 'flow', legalExcluded: true, codes: true, words: [{ source: '\\bsnake_case_token\\b', flags: '' }] })
    expect(banned.words.length, 'a banned word on screen is found').toBeGreaterThan(0)

    await page.setContent('<!doctype html><html><body><main><p>Nothing named, nothing marked.</p></main></body></html>')
    const air = await measure(page, { scope: 'main', template: 'table', legalExcluded: false, codes: true, words: [] })
    const row: PageBudget = { id: 'air', key: 'air', template: 'table', seats: [], census: 'state' }
    const f = findings(air, TEMPLATE_BUDGETS.table, row, null, '1440', 'en')
    expect(f.filter((x) => x.startsWith('measuring air')), 'no h1 and no data-template is a failure, never a zero').toHaveLength(2)
  })

  /* Round 4 · Part 1 (11 Oct 2026): a delta's hue is direction, not a series' paint; and the
     shell's chrome inside <main> is a finding of its own (e2e/fixtures/measure.ts). */
  test('FIXTURE_DELTA_HTML: a mark inside [data-delta] is not a series hue, the series mark still is', async ({ page }) => {
    await page.setViewportSize(SIZES['1440'])
    await page.setContent(FIXTURE_DELTA_HTML)
    const m = await measure(page, { scope: 'main', template: 'record', legalExcluded: true, codes: true, words: [] })
    expect(m.hueMarks, 'the red series mark is found, the green delta inside [data-delta] is not').toEqual(FIXTURE_DELTA_EXPECT.hueMarks)
  })

  test('FIXTURE_CHROME_HTML: the shell chrome inside <main> is counted and found', async ({ page }) => {
    await page.setViewportSize(SIZES['1440'])
    await page.setContent(FIXTURE_CHROME_HTML)
    const m = await measure(page, { scope: 'main', template: 'flow', legalExcluded: true, codes: true, words: [] })
    expect(m.chromeInScope, 'one [data-shell-chrome] inside <main>').toBe(1)
    const row: PageBudget = { id: 'chrome', key: 'chrome', template: 'flow', seats: [], census: 'state' }
    const f = findings(m, TEMPLATE_BUDGETS.flow, row, null, '1440', 'en')
    expect(f.filter((x) => x.startsWith('the shell chrome is inside <main>')), 'the finding names it').toHaveLength(1)
  })
})

test.describe('budgets', () => {
  test.describe.configure({ timeout: 120 * 60_000 })

  let personal = ''

  test.beforeAll(async ({}, info) => {
    info.setTimeout(900_000)
    if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
    personal = (await createPersonal(localeOf(info.project.name))).email
  })

  test.afterAll(async ({}, info) => {
    info.setTimeout(120_000)
    if (personal) await removePersonal(personal)
  })

  test('every page and sheet inside its budget, as the seats that act, at 1440 and 390', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const rows = selectedRows(process.env.BUDGETS_ONLY)
    expect(rows.length, 'BUDGETS_ONLY names no row').toBeGreaterThan(0)
    const measured: Measured[] = []
    const totals: Record<TotalKey, number> = { controls: 0, words: 0, chips: 0 }
    const summed = new Set<string>()

    const fail = (label: string, f: string[]) => {
      const asserted = REPORT ? f.filter((x) => x.startsWith('measuring air') || x.startsWith('cannot be measured')) : f
      expect.soft(asserted, label).toEqual([])
    }

    for (const row of rows) {
      const spec = specOf(row.key)
      const budget = budgetOf(row)
      const resolved = await resolvePath(spec)
      if (!resolved.path) {
        /* Nothing can be opened. A BUDGET_DEBT row · unmeasured for the seat holds the finding:
           printed below as held, never asserted, in report and full mode alike. It is never
           measured, so it is never stale — unlike a measured debt, nothing here can say "delete
           the BUDGET_DEBT row"; it goes by hand when the seed gains the row. Without one, the
           finding fails in both modes. */
        const f = [`cannot be measured: the seed gives no ${resolved.missing ?? 'parameter'} (air — a BUDGET_DEBT row · unmeasured names why, or the seed gains the row)`]
        for (const ref of row.seats) {
          const code = seatCode(ref)
          const debt = debtFor(row, code, 'unmeasured')
          measured.push({ id: row.id, key: row.key, seat: code, size: '1440', path: spec.path, findings: f, metrics: null, ...(debt ? { held: `BUDGET_DEBT ${debt.id} · ${debt.seat} · unmeasured: ${debt.why}` } : {}) })
          if (!debt) fail(`${row.id} ${row.key} · ${code}`, f)
        }
        continue
      }
      for (const [i, ref] of row.seats.entries()) {
        const code = seatCode(ref)
        const email = seatEmail(code, spec, personal)
        const path = withParams(resolved.path, { ...(row.query ?? {}), ...(seatQuery(ref) ?? {}) })
        for (const size of ORDER) {
          const label = `${row.id} ${row.key} · ${code} · ${size} · ${locale}`
          const ctx = await contextFor(browser, email, size)
          const page = await ctx.newPage()
          let f: string[]
          let m: Metrics | null = null
          try {
            const res = await page.goto(`/${locale}${path}`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
            await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
            await page.waitForTimeout(250)
            const landed: string[] = []
            if (row.lands) {
              const at = new URL(page.url()).pathname.replace(/\/$/, '')
              if (at !== `/${locale}${row.lands}`) landed.push(`lands on ${at}, not /${locale}${row.lands}`)
            }
            if (row.open) {
              const trigger = page.locator(row.open.click).first()
              await trigger.waitFor({ state: 'visible', timeout: 15_000 })
              await trigger.click()
            }
            if (scopeOf(row) === 'sheet') {
              await page.locator('[data-slot="sheet-content"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
              await page.waitForTimeout(250)
            }
            m = await measure(page, { scope: scopeOf(row), template: row.template, legalExcluded: budget.legalExcluded, codes: budget.codes, words: screenWords(code, locale) })
            m.status = res?.status()
            f = [...landed, ...findings(m, budget, row, code, size, locale)]
            /* The totals: English, 1440, each counted page once, as its primary seat. */
            if (locale === 'en' && size === '1440' && i === 0 && (row.census === 'page' || row.census === 'addition') && !summed.has(row.key)) {
              summed.add(row.key)
              totals.controls += m.controlsAboveFold
              totals.words += m.wordsAboveFold
              totals.chips += m.chipsTotal
            }
          } catch (e) {
            f = [`cannot be measured: ${(e as Error).message.split('\n')[0]}`]
          } finally {
            await ctx.close()
          }
          measured.push({ id: row.id, key: row.key, seat: code, size, path, findings: f, metrics: m })
          fail(label, f)
        }
      }
    }

    // ── the whole-app totals (§12): English only, and only on a whole run ─────────────────
    const whole = rows.length === PAGE_BUDGETS.filter((r) => r.census !== 'exempt').length
    const ratchet: string[] = []
    if (locale === 'en' && whole) {
      for (const k of Object.keys(totals) as TotalKey[]) {
        const ceiling = TOTALS.ceilings[k]
        if (!REPORT) expect.soft(totals[k], `TOTALS · ${k} (primary seats, en, 1440)`).toBeLessThanOrEqual(ceiling)
        if (totals[k] < ceiling * RATCHET_HINT) ratchet.push(`lower TOTALS.ceilings.${k} to ${Math.ceil(totals[k] * 1.05)} (measured ${totals[k]}, ceiling ${ceiling})`)
      }
    }

    // ── the report ──────────────────────────────────────────────────────────────────────
    const failing = measured.filter((x) => x.findings.length && !x.held)
    const held = measured.filter((x) => x.held)
    const pages = new Set(rows.filter((r) => r.census !== 'sheet').map((r) => r.key)).size
    const sheets = rows.filter((r) => r.census === 'sheet').length
    const pad = (s: string | number, n: number) => String(s).padStart(n)
    const lines = [
      '',
      `BUDGETS · ${locale} · ${pages} pages · ${sheets} sheets · ${measured.length} measurements · ${failing.length} failing · ${held.length} held as debt${REPORT ? ' · REPORT MODE' : ''}`,
      ...failing.map((x) => `✗ ${x.id} ${x.key} · ${x.seat} · ${x.size} · ${x.findings.join(' · ')}`),
      ...held.map((x) => `○ ${x.id} ${x.key} · ${x.seat} · ${x.findings.join(' · ')} · held by ${x.held}`),
      ...(locale === 'en' && whole
        ? [
            'TOTALS (primary seats, en, 1440)      now   ceiling    plan   24 Sep',
            ...(Object.keys(totals) as TotalKey[]).map(
              (k) => `  ${k.padEnd(34)} ${pad(totals[k], 6)} ${pad(TOTALS.ceilings[k], 8)} ${pad(TOTALS.plan[k], 7)} ${pad(TOTALS.sep24[k], 8)}`,
            ),
            ...ratchet,
          ]
        : []),
      '',
    ]
    console.log(lines.join('\n'))
    info.annotations.push({ type: 'budgets', description: lines.join('\n') })
    if (REPORT) {
      const dir = join(__dirname, '..', '.budgets')
      mkdirSync(dir, { recursive: true })
      const measuredOn = new SystemClock().now().toISOString().slice(0, 10)
      writeFileSync(join(dir, `${locale}.json`), JSON.stringify({ locale, measuredOn, base: baseURL(), totals, ratchet, measured }, null, 1))
    }
  })
})
