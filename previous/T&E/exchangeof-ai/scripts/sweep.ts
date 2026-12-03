/* `pnpm sweep` — the founder's screenshots and the budget report, from the gate's own numbers
   (Wave 7, 26 Sep 2026; w7-hold-line.md §9).

   The scratchpad's two scripts (sweep-shots.ts and stop-shots.ts) as one tool in the repository.
   It opens every row of e2e/budgets.ts as the seats that act on it — signing in through the repo's
   own door (e2e/fixtures/auth.ts), never a seat switch — measures each with the same `measure()`
   and `findings()` the gate uses (e2e/fixtures/measure.ts), and takes a screenshot. What the
   founder is shown and what `pnpm test:e2e` holds are the same numbers.

     pnpm sweep --base http://localhost:3100 [--only P10,S01,...] [--seats primary|all]
                [--sizes 1440,390] [--themes light,dark] [--locales en,tr] [--out sweep-out/<date>] [--gate]

   The defaults are a founder stop's (DESIGN-DIRECTION §5: "Sweep dark, TR and 390 on every page"):
   every seat, both sizes, both themes, both locales.

   It writes, under --out:
     · metrics.json — the measure per row × seat × size × theme × locale, with its findings;
     · report.txt   — every finding, then the whole-app totals as now / ceiling / plan / 24 Sep
                      (English, 1440, light, each counted page's primary seat — the gate's footing);
     · <area>/<id>-<seat>-<size>-<theme>-<locale>.png — full page when the page scrolls.

   IT IS A REPORT, NOT A GATE: it exits 0 whatever it finds, unless --gate (then 1 on any finding,
   for use before pushing).

   IT STARTS NO SERVER. Start the app first (`pnpm ports 3100 && pnpm build && pnpm start -p 3100`)
   and stop it after; the tool says so when --base does not answer.

   IT REFUSES TO RUN BESIDE AN E2E RUN (exit 2): it reads the seeded rows the pages open, and makes
   and removes the personal seat, and nothing else may touch Postgres while `pnpm test:e2e` runs. */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser, type BrowserContext } from '@playwright/test'

import {
  budgetOf,
  PAGE_BUDGETS,
  RATCHET_HINT,
  scopeOf,
  screenWords,
  seatCode,
  seatEmail,
  seatQuery,
  selectedRows,
  specOf,
  TOTALS,
  type SeatCode,
  type TotalKey,
} from '../e2e/budgets'
import { storageStateFor } from '../e2e/fixtures/auth'
import { findings, measure, SIZES, type Metrics, type Size } from '../e2e/fixtures/measure'
import { resolvePath } from '../e2e/fixtures/params'
import { createPersonal, removePersonal } from '../e2e/fixtures/personal'
import { SystemClock } from '../lib/clock'

type Locale = 'en' | 'tr'
type Theme = 'light' | 'dark'

type Options = {
  base: string
  only: string | undefined
  seats: 'primary' | 'all'
  sizes: Size[]
  themes: Theme[]
  locales: Locale[]
  out: string
  gate: boolean
}

function usage(msg: string): never {
  console.error(`${msg}\nusage: pnpm sweep --base http://localhost:3100 [--only P10,S01] [--seats primary|all] [--sizes 1440,390] [--themes light,dark] [--locales en,tr] [--out sweep-out/<date>] [--gate]`)
  process.exit(2)
}

function list<T extends string>(value: string, allowed: readonly T[], flag: string): T[] {
  const out = value.split(',').map((s) => s.trim()).filter(Boolean)
  for (const v of out) if (!(allowed as readonly string[]).includes(v)) usage(`${flag}: ${v} is not one of ${allowed.join(', ')}`)
  return out as T[]
}

function parse(argv: string[]): Options {
  const today = new SystemClock().now().toISOString().slice(0, 10)
  const o: Options = { base: '', only: undefined, seats: 'all', sizes: ['1440', '390'], themes: ['light', 'dark'], locales: ['en', 'tr'], out: join('sweep-out', today), gate: false }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    const value = () => argv[++i] ?? usage(`${flag} needs a value`)
    switch (flag) {
      case '--base': o.base = value().replace(/\/$/, ''); break
      case '--only': o.only = value(); break
      case '--seats': o.seats = list(value(), ['primary', 'all'] as const, flag)[0] ?? 'all'; break
      case '--sizes': o.sizes = list(value(), ['1440', '390'] as const, flag); break
      case '--themes': o.themes = list(value(), ['light', 'dark'] as const, flag); break
      case '--locales': o.locales = list(value(), ['en', 'tr'] as const, flag); break
      case '--out': o.out = value(); break
      case '--gate': o.gate = true; break
      default: usage(`unknown flag ${flag}`)
    }
  }
  if (!o.base) usage('--base is required: the server you started (the sweep starts none)')
  return o
}

/** A live `playwright test` is using the database. */
function e2eRunning(): boolean {
  try {
    return execFileSync('pgrep', ['-f', 'playwright test'], { encoding: 'utf8' }).trim().length > 0
  } catch {
    return false // pgrep exits 1 when nothing matches
  }
}

async function answers(base: string): Promise<boolean> {
  try {
    await fetch(`${base}/en`, { redirect: 'manual', signal: AbortSignal.timeout(15_000) })
    return true
  } catch {
    return false
  }
}

async function contextFor(browser: Browser, base: string, email: string | null, size: Size, theme: Theme): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    ...(email ? { storageState: await storageStateFor(email, { verify: true }) } : {}),
    baseURL: base,
    viewport: SIZES[size],
    colorScheme: theme,
    deviceScaleFactor: 1,
  })
  await ctx.addCookies([
    { name: 'sidebar_state', value: 'true', url: base },
    { name: 'te-theme', value: theme, url: base },
  ])
  // tsx/esbuild's keepNames wraps the measure's inner functions in __name(); give the page one.
  await ctx.addInitScript('globalThis.__name = (fn) => fn')
  return ctx
}

function withParams(path: string, q: Record<string, string>): string {
  if (Object.keys(q).length === 0) return path
  const u = new URL(path, 'http://sweep.invalid')
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v)
  return `${u.pathname}${u.search}`
}

type Entry = { id: string; key: string; seat: SeatCode; size: Size; theme: Theme; locale: Locale; path: string; status?: number; file?: string; findings: string[]; errors: string[]; metrics: Metrics | null }

async function main(): Promise<void> {
  const o = parse(process.argv.slice(2))
  if (e2eRunning()) {
    console.error('An e2e run is using the database. Wait for it, then run the sweep.')
    process.exit(2)
  }
  if (!(await answers(o.base))) {
    console.error(`${o.base} does not answer. Start the app first: pnpm ports 3100 && pnpm build && pnpm start -p 3100. Stop it after.`)
    process.exit(2)
  }
  process.env.E2E_BASE_URL = o.base // e2e/fixtures/auth.ts signs in against it
  mkdirSync(o.out, { recursive: true })

  const rows = selectedRows(o.only)
  if (rows.length === 0) usage(`--only ${o.only} names no row of e2e/budgets.ts`)
  const needsPersonal = rows.some((r) => r.seats.some((s) => seatCode(s) === 'PERS'))
  const personal: Partial<Record<Locale, string>> = {}
  const browser = await chromium.launch()
  const entries: Entry[] = []
  const totals: Record<TotalKey, number> = { controls: 0, words: 0, chips: 0 }
  const summed = new Set<string>()
  try {
    if (needsPersonal) for (const l of o.locales) personal[l] = (await createPersonal(l)).email
    for (const locale of o.locales) {
      for (const row of rows) {
        const spec = specOf(row.key)
        const budget = budgetOf(row)
        const resolved = await resolvePath(spec)
        const seats = o.seats === 'primary' ? row.seats.slice(0, 1) : row.seats
        for (const [i, ref] of seats.entries()) {
          const code = seatCode(ref)
          if (!resolved.path) {
            entries.push({ id: row.id, key: row.key, seat: code, size: '1440', theme: 'light', locale, path: spec.path, findings: [`cannot be measured: the seed gives no ${resolved.missing ?? 'parameter'}`], errors: [], metrics: null })
            continue
          }
          const email = seatEmail(code, spec, personal[locale] ?? '')
          const path = withParams(resolved.path, { ...(row.query ?? {}), ...(seatQuery(ref) ?? {}) })
          for (const size of o.sizes) {
            for (const theme of o.themes) {
              const ctx = await contextFor(browser, o.base, email, size, theme)
              const page = await ctx.newPage()
              const errors: string[] = []
              page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`))
              page.on('console', (m) => {
                if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`)
              })
              const entry: Entry = { id: row.id, key: row.key, seat: code, size, theme, locale, path, findings: [], errors, metrics: null }
              try {
                const res = await page.goto(`/${locale}${path}`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
                await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
                await page.waitForTimeout(250)
                if (row.open) {
                  const trigger = page.locator(row.open.click).first()
                  await trigger.waitFor({ state: 'visible', timeout: 15_000 })
                  await trigger.click()
                }
                if (scopeOf(row) === 'sheet') {
                  await page.locator('[data-slot="sheet-content"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
                  await page.waitForTimeout(250)
                }
                const m = await measure(page, { scope: scopeOf(row), template: row.template, legalExcluded: budget.legalExcluded, codes: budget.codes, words: screenWords(code, locale) })
                m.status = res?.status()
                entry.status = m.status
                entry.metrics = m
                entry.findings = findings(m, budget, row, code, size, locale)
                if (locale === 'en' && size === '1440' && theme === 'light' && i === 0 && (row.census === 'page' || row.census === 'addition') && !summed.has(row.key)) {
                  summed.add(row.key)
                  totals.controls += m.controlsAboveFold
                  totals.words += m.wordsAboveFold
                  totals.chips += m.chipsTotal
                }
                const dir = join(o.out, spec.area)
                mkdirSync(dir, { recursive: true })
                const file = join(dir, `${row.id}-${code}-${size}-${theme}-${locale}.png`)
                const tall = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 2)
                await page.screenshot({ path: file, fullPage: tall && scopeOf(row) === 'main' })
                entry.file = file
              } catch (e) {
                entry.findings = [`cannot be measured: ${(e as Error).message.split('\n')[0]}`]
              } finally {
                await ctx.close()
              }
              entries.push(entry)
              process.stdout.write(entry.findings.length ? 'x' : '.')
            }
          }
        }
      }
    }
  } finally {
    await browser.close()
    for (const email of Object.values(personal)) if (email) await removePersonal(email)
  }

  const whole = o.locales.includes('en') && o.sizes.includes('1440') && o.themes.includes('light') && rows.length === PAGE_BUDGETS.filter((r) => r.census !== 'exempt').length
  const pad = (s: string | number, n: number) => String(s).padStart(n)
  const failing = entries.filter((e) => e.findings.length)
  const report = [
    `SWEEP · ${o.base} · ${rows.length} rows · ${entries.length} measurements · ${failing.length} with findings`,
    ...failing.map((e) => `✗ ${e.id} ${e.key} · ${e.seat} · ${e.size} · ${e.theme} · ${e.locale} · ${e.findings.join(' · ')}`),
    ...entries.filter((e) => e.errors.length).map((e) => `! ${e.id} ${e.seat} ${e.size} ${e.theme} ${e.locale}: ${e.errors.length} console error(s): ${e.errors[0]}`),
    '',
    ...(whole
      ? [
          'TOTALS (primary seats, en, 1440, light)   now   ceiling    plan   24 Sep',
          ...(Object.keys(totals) as TotalKey[]).map(
            (k) => `  ${k.padEnd(38)} ${pad(totals[k], 6)} ${pad(TOTALS.ceilings[k], 8)} ${pad(TOTALS.plan[k], 7)} ${pad(TOTALS.sep24[k], 8)}`,
          ),
          ...(Object.keys(totals) as TotalKey[])
            .filter((k) => totals[k] > TOTALS.ceilings[k] || totals[k] < TOTALS.ceilings[k] * RATCHET_HINT)
            .map((k) => (totals[k] > TOTALS.ceilings[k] ? `  ✗ ${k} is over its ceiling` : `  lower TOTALS.ceilings.${k} to ${Math.ceil(totals[k] * 1.05)}`)),
        ]
      : ['TOTALS: not summed (they need every row, English, 1440 and light)']),
    '',
  ].join('\n')
  writeFileSync(join(o.out, 'metrics.json'), JSON.stringify({ base: o.base, options: o, totals, entries }, null, 1))
  writeFileSync(join(o.out, 'report.txt'), report)
  console.log(`\n${report}`)
  console.log(`Written to ${o.out}. The server you started is still running: stop it.`)
  const overTotals = whole && (Object.keys(totals) as TotalKey[]).some((k) => totals[k] > TOTALS.ceilings[k])
  if (o.gate && (failing.length > 0 || overTotals)) process.exitCode = 1
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
