/* `scripts/landing-shots.ts` — the landing page's review-loop screenshots (landing rebuild, Part 1).

   One section of the signed-out landing, shot the way a reviewer needs to read it: both sizes, both
   themes, both locales, plus the three stills that prove the motion and theme fallbacks, optional
   video and, for the How section, each step on its own.

     pnpm exec tsx scripts/landing-shots.ts --base http://localhost:3000 --section hero --out <dir>
                [--video] [--steps] [--sizes 1440,390] [--themes light,dark] [--locales en,tr]

   For each size (1440 x 810, 390 x 760) x theme x locale it opens `<base>/<locale>`, sets the theme
   through the `te-theme` cookie AND `colorScheme` emulation (the way scripts/sweep.ts does), waits
   for the network and `document.fonts.ready`, scrolls `[data-landing-section="<section>"]` into
   view, waits 2.5 s for its motion to settle and shoots that element to
   `<out>/<section>-<size>-<theme>-<locale>.png`.

   EXTRA STILLS (always, English, 1440):
     <section>-1440-reduced-en.png        prefers-reduced-motion: reduce, light theme;
     <section>-1440-system-light-en.png   NO `te-theme` cookie, OS colour scheme light;
     <section>-1440-system-dark-en.png    NO `te-theme` cookie, OS colour scheme dark.
   The two system stills are the proof of the follow-the-system fallback: under each, the script
   prints the `<html data-theme>` stamp and the body's background so the result can be read without
   opening the image.

   --video     6 s of the section at 1440, light, English and Turkish, as `<out>/<section>-<locale>.webm`
               (a context of its own with recordVideo; the clip starts at page load).
   --steps     with `--section how`: every `[data-landing-step]` scrolled into view and shot as
               `<out>/how-step-<n>-<size>-<theme>-<locale>.png` (n counts from 1, in page order).

   ZERO THIRD-PARTY REQUESTS (CLAUDE.md rule 8). Every request of every page load is recorded; one
   that is not on --base's origin fails the run (exit 1, every offender listed). data: and blob:
   URLs are not requests and are not counted.

   THE LANDING'S OWN BEACON IS ANSWERED 204 HERE: the page counts a view per load into the daily
   counter, and a review loop must not move a real number. The request is still logged.

   IT STARTS NO SERVER. Start the app first, and stop it after; the tool says so when --base does
   not answer. It refuses to run beside an e2e run (exit 2): the landing reads the published series
   from Postgres, and nothing else may touch the database while `pnpm test:e2e` runs.

   Standalone tooling: playwright and node built-ins only, no app imports. Exit 0 when every file was
   written and every request was first-party; 1 otherwise; 2 on a usage or environment error. */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'

type Locale = 'en' | 'tr'
type Theme = 'light' | 'dark'
type Size = '1440' | '390'

const SIZES: Readonly<Record<Size, { width: number; height: number }>> = {
  '1440': { width: 1440, height: 810 },
  '390': { width: 390, height: 760 },
}
/** How long a section's motion gets to settle after it is scrolled into view. */
const SETTLE_MS = 2500
/** The same, for a step that is scrolled into view inside the How section. */
const STEP_SETTLE_MS = 1000
/** The length of a --video clip once the section is in view. */
const VIDEO_MS = 6000
/** The landing's first-party counter (lib/landing/contract.ts). Answered 204 so a shot never counts. */
const BEACON_ROUTE = '**/api/v1/landing/beacon'

const USAGE =
  'usage: pnpm exec tsx scripts/landing-shots.ts --base http://localhost:3000 --section hero --out <dir> [--video] [--steps] [--sizes 1440,390] [--themes light,dark] [--locales en,tr]'

const HELP = `${USAGE}

  --base      the server you started (required); the shots start none
  --section   the value of [data-landing-section] to shoot (default hero)
  --out       the directory the PNGs and videos go to (required; created)
  --video     also record 6 s of the section at 1440, light, en and tr, as <section>-<locale>.webm
  --steps     with --section how: also shoot every [data-landing-step] as how-step-<n>-<size>-<theme>-<locale>.png
  --sizes     1440, 390 (default both)
  --themes    light, dark (default both)
  --locales   en, tr (default both)
  --help      this text

Always also written (English, 1440): <section>-1440-reduced-en.png (reduced motion), and
<section>-1440-system-light-en.png / -system-dark-en.png (no te-theme cookie, OS scheme light / dark).
Every request is logged; one off the --base origin fails the run (exit 1). Exit 2 on a usage error.`

type Options = {
  base: string
  origin: string
  section: string
  out: string
  video: boolean
  steps: boolean
  sizes: Size[]
  themes: Theme[]
  locales: Locale[]
}

function usage(msg: string): never {
  console.error(`${msg}\n${USAGE}`)
  process.exit(2)
}

function list<T extends string>(value: string, allowed: readonly T[], flag: string): T[] {
  const out = value.split(',').map((s) => s.trim()).filter(Boolean)
  if (out.length === 0) usage(`${flag} needs at least one of ${allowed.join(', ')}`)
  for (const v of out) if (!(allowed as readonly string[]).includes(v)) usage(`${flag}: ${v} is not one of ${allowed.join(', ')}`)
  return out as T[]
}

function parse(argv: string[]): Options {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP)
    process.exit(0)
  }
  const o: Options = { base: '', origin: '', section: 'hero', out: '', video: false, steps: false, sizes: ['1440', '390'], themes: ['light', 'dark'], locales: ['en', 'tr'] }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    const value = () => argv[++i] ?? usage(`${flag} needs a value`)
    switch (flag) {
      case '--base': o.base = value().replace(/\/$/, ''); break
      case '--section': o.section = value(); break
      case '--out': o.out = value(); break
      case '--video': o.video = true; break
      case '--steps': o.steps = true; break
      case '--sizes': o.sizes = list(value(), ['1440', '390'] as const, flag); break
      case '--themes': o.themes = list(value(), ['light', 'dark'] as const, flag); break
      case '--locales': o.locales = list(value(), ['en', 'tr'] as const, flag); break
      default: usage(`unknown flag ${flag}`)
    }
  }
  if (!o.base) usage('--base is required: the server you started (the shots start none)')
  if (!o.out) usage('--out is required: the directory the shots go to')
  try {
    o.origin = new URL(o.base).origin
  } catch {
    usage(`--base ${o.base} is not a URL`)
  }
  if (!/^[a-z][a-z0-9-]*$/.test(o.section)) usage(`--section ${o.section} is not a section name (lower-case letters, digits, hyphens)`)
  if (o.steps && o.section !== 'how') console.error('--steps only applies to --section how; ignored.')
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

type Log = { loads: number; requests: number; off: Set<string> }

/** Record every request the context makes; keep the ones that leave the origin. */
function watch(ctx: BrowserContext, origin: string, where: string, log: Log): void {
  ctx.on('request', (req) => {
    const url = req.url()
    let u: URL
    try {
      u = new URL(url)
    } catch {
      log.requests++
      log.off.add(`${where}  ${url}`)
      return
    }
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return
    log.requests++
    if (u.origin !== origin) log.off.add(`${where}  ${url}`)
  })
}

type Load = {
  where: string
  locale: Locale
  size: Size
  /** The `te-theme` cookie's value; null sends none. */
  cookie: Theme | null
  /** The OS colour scheme the browser reports. */
  scheme: Theme
  reduced: boolean
  settleMs: number
  videoDir?: string
}

/** Load `/<locale>` as `p` describes and bring the section into view, settled. */
async function open(browser: Browser, o: Options, log: Log, p: Load): Promise<{ ctx: BrowserContext; page: Page; section: Locator }> {
  const ctx = await browser.newContext({
    baseURL: o.base,
    viewport: SIZES[p.size],
    colorScheme: p.scheme,
    reducedMotion: p.reduced ? 'reduce' : 'no-preference',
    deviceScaleFactor: 1,
    ...(p.videoDir ? { recordVideo: { dir: p.videoDir, size: SIZES[p.size] } } : {}),
  })
  try {
    watch(ctx, o.origin, p.where, log)
    if (p.cookie) await ctx.addCookies([{ name: 'te-theme', value: p.cookie, url: o.base }])
    // tsx/esbuild's keepNames wraps inner functions in __name(); give the page one (as sweep.ts does).
    await ctx.addInitScript('globalThis.__name = (fn) => fn')
    await ctx.route(BEACON_ROUTE, (route) => route.fulfill({ status: 204 }))
    const page = await ctx.newPage()
    log.loads++
    await page.goto(`/${p.locale}`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const section = page.locator(`[data-landing-section="${o.section}"]`).first()
    await section.waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {
      throw new Error(`no [data-landing-section="${o.section}"] on /${p.locale} within 15 s`)
    })
    await section.scrollIntoViewIfNeeded()
    if (p.settleMs > 0) await page.waitForTimeout(p.settleMs)
    return { ctx, page, section }
  } catch (e) {
    await ctx.close().catch(() => {})
    throw e
  }
}

const firstLine = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0] ?? 'unknown error'

type Run = { o: Options; browser: Browser; log: Log; files: string[]; problems: string[] }

function wrote(run: Run, file: string): void {
  run.files.push(file)
  console.log(file)
}

type Still = Omit<Load, 'settleMs' | 'videoDir'> & { file: string; steps: boolean; probe: boolean }

async function still(run: Run, p: Still): Promise<void> {
  const { o } = run
  let ctx: BrowserContext | undefined
  try {
    const opened = await open(run.browser, o, run.log, { ...p, settleMs: SETTLE_MS })
    ctx = opened.ctx
    await opened.section.screenshot({ path: p.file })
    wrote(run, p.file)
    if (p.probe) {
      // What the page did with no cookie: the stamp on <html> (none = it follows the OS) and the ground it drew.
      const seen = await opened.page.evaluate(() => `html data-theme=${document.documentElement.getAttribute('data-theme') ?? 'none'} · body background ${getComputedStyle(document.body).backgroundColor}`)
      console.log(`  ${seen}`)
    }
    if (p.steps) {
      const steps = opened.page.locator('[data-landing-step]')
      const n = await steps.count()
      if (n === 0) run.problems.push(`${p.where}: no [data-landing-step] on the page`)
      for (let i = 0; i < n; i++) {
        const step = steps.nth(i)
        await step.scrollIntoViewIfNeeded()
        await opened.page.waitForTimeout(STEP_SETTLE_MS)
        const file = join(o.out, `how-step-${i + 1}-${p.size}-${p.cookie ?? p.scheme}-${p.locale}.png`)
        await step.screenshot({ path: file })
        wrote(run, file)
      }
    }
  } catch (e) {
    run.problems.push(`${p.where}: ${firstLine(e)}`)
  } finally {
    await ctx?.close().catch(() => {})
  }
}

async function clip(run: Run, locale: Locale): Promise<void> {
  const { o } = run
  const where = `1440 light ${locale} video`
  const dir = mkdtempSync(join(tmpdir(), 'landing-video-'))
  let ctx: BrowserContext | undefined
  try {
    const opened = await open(run.browser, o, run.log, { where, locale, size: '1440', cookie: 'light', scheme: 'light', reduced: false, settleMs: 0, videoDir: dir })
    ctx = opened.ctx
    const recording = opened.page.video()
    await opened.page.waitForTimeout(VIDEO_MS)
    await ctx.close() // the file is final only once the context is closed
    ctx = undefined
    if (!recording) throw new Error('the context recorded no video')
    const dest = join(o.out, `${o.section}-${locale}.webm`)
    copyFileSync(await recording.path(), dest)
    wrote(run, dest)
  } catch (e) {
    run.problems.push(`${where}: ${firstLine(e)}`)
  } finally {
    await ctx?.close().catch(() => {})
    rmSync(dir, { recursive: true, force: true })
  }
}

async function main(): Promise<void> {
  const o = parse(process.argv.slice(2))
  if (e2eRunning()) {
    console.error('An e2e run is using the database (the landing reads the published series). Wait for it, then run the shots.')
    process.exit(2)
  }
  if (!(await answers(o.base))) {
    console.error(`${o.base} does not answer. Start the app first (pnpm ports 3000 && pnpm dev), and stop it after.`)
    process.exit(2)
  }
  mkdirSync(o.out, { recursive: true })

  const log: Log = { loads: 0, requests: 0, off: new Set() }
  const browser = await chromium.launch()
  const run: Run = { o, browser, log, files: [], problems: [] }
  const withSteps = o.steps && o.section === 'how'
  try {
    for (const size of o.sizes) {
      for (const theme of o.themes) {
        for (const locale of o.locales) {
          await still(run, { where: `${size} ${theme} ${locale}`, locale, size, cookie: theme, scheme: theme, reduced: false, file: join(o.out, `${o.section}-${size}-${theme}-${locale}.png`), steps: withSteps, probe: false })
        }
      }
    }
    await still(run, { where: '1440 reduced en', locale: 'en', size: '1440', cookie: 'light', scheme: 'light', reduced: true, file: join(o.out, `${o.section}-1440-reduced-en.png`), steps: false, probe: false })
    for (const scheme of ['light', 'dark'] as const) {
      await still(run, { where: `1440 system-${scheme} en`, locale: 'en', size: '1440', cookie: null, scheme, reduced: false, file: join(o.out, `${o.section}-1440-system-${scheme}-en.png`), steps: false, probe: true })
    }
    if (o.video) for (const locale of ['en', 'tr'] as const) await clip(run, locale)
  } finally {
    await browser.close()
  }

  console.log('')
  console.log(`${run.files.length} file(s) written to ${o.out}`)
  console.log(`${log.loads} page load(s), ${log.requests} request(s) recorded.`)
  if (log.off.size > 0) {
    console.error(`FAIL: ${log.off.size} request(s) left ${o.origin} (zero third-party requests, CLAUDE.md rule 8):`)
    for (const line of [...log.off].sort()) console.error(`  ${line}`)
    process.exitCode = 1
  } else {
    console.log(`Every request stayed on ${o.origin}.`)
  }
  if (run.problems.length > 0) {
    console.error(`FAIL: ${run.problems.length} shot(s) could not be taken:`)
    for (const line of run.problems) console.error(`  ${line}`)
    process.exitCode = 1
  }
  console.log('The server you started is still running: stop it.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
