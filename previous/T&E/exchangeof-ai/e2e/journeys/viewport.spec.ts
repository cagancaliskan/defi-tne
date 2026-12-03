/* THE VIEWPORT REPORTER — what actually overflows, in pixels.

   The founder's rule, 20 September 2026: "no pages should need scrolling sideways or
   downwards, no scrolling. design all UIs according to that principle, users cannot guess
   they should scroll."

   NOTHING IN THIS REPOSITORY MEASURED IT. Before this file, `grep -riE "scroll|viewport"`
   over e2e/journeys returned nothing, so the rule was stated and never checked — and the
   approved exemplar (/register) overflows a 720-high viewport today, by arithmetic off the
   CSS alone. A rule with no number behind it gets re-broken on page 40 of 133.

   THIS SPEC FAILS ON NOTHING. It is a reporter: it opens every route in the project's
   locale, at the two sizes docs/ui-rules.md §8 asks for screenshots at, and prints what
   overflows and by how much. Fixing pages against that list is the work; the list is not
   the judge. When the founder has answered what the page budget becomes (§2's "ten rows"),
   this is the file that grows an assertion.

   BOTH LOCALES ON PURPOSE. Turkish is the longer language — "Yalnızca müşteri kuruluşları"
   against "Customer organisations only" — so it wraps where English does not, and a height
   measured only in English is measured in the easy case.

   OFF BY DEFAULT. One test per locale, skipped unless VIEWPORT_REPORT is set, so
   `pnpm test:e2e` keeps its wall clock. To read it:

     VIEWPORT_REPORT=1 pnpm test:e2e --grep viewport

   Output: a table on stdout, worst first, and the same rows as JSON at
   e2e/.viewport/<locale>.json for a diff between two runs.

   AND ONE DESCRIBE THAT DOES FAIL (22 Sep 2026, plan §3.6). "The workspace holds the fold"
   is a SIBLING describe, not a test inside the reporter's: the reporter's `test.skip` is
   describe-scoped, and an assertion nested under it would be skipped with it on every
   ordinary run. It is always on, and asserts only the routes in `WORKSPACE_ROUTES` — the
   one-screen workspaces, whose whole contract is the fold — grown one approved area at a
   time. Unlike the reporter, an absent marker FAILS there: a fold check that cannot find
   what it measures is measuring air.

   THE FOLD'S GATE IS NOW budgets.spec.ts (Wave 7, 26 Sep 2026; w7-hold-line.md §4–§5). The fold
   is asserted per template there — every row of e2e/budgets.ts, as the seats that act, at both
   sizes, in both locales — together with the rest of the plan's §10 budgets. This file stays
   what it was: the reporter (the whole-document overflow, worst first) and the Market's
   one-screen rule below, with the rail open and collapsed. */
import { expect, test, type Browser, type BrowserContext } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { baseURL, storageStateFor } from '../fixtures/auth'
import { isolateJourney } from '../fixtures/isolation'
import { resolvePath } from '../fixtures/params'
import { ROUTES, seatFor, type RouteSpec } from '../routes'

/* This spec submits nothing, but the invariant is the invariant: every journey restores the
   walkthrough clocks around itself, and `PENDING` in tests/perimeter/journey-isolation.test.ts
   may only shrink (never grow by one more file that "only reads"). */
isolateJourney(test)

/** The two sizes §8 requires screenshots at. Width first, then the height a real browser
 *  window leaves after the OS bar and the browser's own chrome — ~90px off 900. */
const SIZES = [
  { name: 'desktop', width: 1440, height: 810 },
  { name: 'mobile', width: 390, height: 760 },
] as const

type Row = {
  route: string
  path: string
  size: string
  contentHeight: number
  viewportHeight: number
  overflowY: number
  overflowX: number
  /** px by which each lands BELOW the first screen. 0 means it is in view (§2, the fold). */
  titleBelowFold: number
  actionsBelowFold: number
  kpiBelowFold: number
  /* WHETHER THE MARKER WAS THERE AT ALL. Without this, "0 pages break the fold" and "the
     selector matched nothing on any page" are the same number, and the spec would report a
     clean sweep while measuring air. tests/perimeter/inv-24-message-keys.test.ts guards
     itself the same way (`expect(FILES.length).toBeGreaterThan(500)`). */
  titleFound: boolean
  actionsFound: boolean
  kpiFound: boolean
  /** The deepest element wider than the viewport, when the page scrolls sideways. */
  widest: string | null
}

/** The first allowed seat with a seeded account, or null for a route anyone may open. */
function seatOf(spec: RouteSpec): string | null {
  if (spec.allowed === 'anyone') return null
  for (const role of spec.allowed) {
    const email = seatFor(spec, role)
    if (email) return email
  }
  return null
}

const contexts = new Map<string, BrowserContext>()
async function contextFor(browser: Browser, seat: string | null): Promise<BrowserContext> {
  const key = seat ?? '@anonymous'
  const existing = contexts.get(key)
  if (existing) return existing
  const ctx = await browser.newContext(seat ? { storageState: await storageStateFor(seat, { verify: true }) } : {})
  contexts.set(key, ctx)
  return ctx
}

test.describe('viewport', () => {
  test.skip(!process.env.VIEWPORT_REPORT, 'reporter only — set VIEWPORT_REPORT=1 to run it')
  test.describe.configure({ timeout: 30 * 60_000 })

  test('report what overflows, and by how much', async ({ browser }, info) => {
    const locale = info.project.name === 'tr' ? 'tr' : 'en'
    const rows: Row[] = []
    const unreachable: string[] = []

    const specs = ROUTES.filter((s) => s.locale === 'both' && !s.skip)

    for (const spec of specs) {
      const seat = seatOf(spec)
      if (spec.allowed !== 'anyone' && !seat) {
        unreachable.push(`${spec.key} — no seeded seat`)
        continue
      }
      const resolved = await resolvePath(spec)
      if (!resolved.path) {
        unreachable.push(`${spec.key} — ${resolved.missing ?? 'no param'}`)
        continue
      }

      const ctx = await contextFor(browser, seat)
      const page = await ctx.newPage()
      try {
        for (const size of SIZES) {
          await page.setViewportSize({ width: size.width, height: size.height })
          await page.goto(`/${locale}${resolved.path}`, { waitUntil: 'domcontentloaded' })
          await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})

          /* documentElement AND body: a wide table escaping its wrapper grows body's
             scrollWidth while documentElement's stays at the viewport. Take the worse. */
          /* THE FOLD (ui-rules.md §2, founder 21 Sep 2026). The document may run past the
             first screen; what the page is FOR may not. Three things are measured, all by
             their bottom edge, because a control half in view is a control you can miss:
               · the <h1> — the page's own name
               · [data-page-actions] — the action the page exists to offer
               · the first `.kpi` — the headline figure the page is named after
             Absent markers are not violations; a page with no action has no action to miss. */
          const m = await page.evaluate(() => {
            const bottom = (sel: string): number | null => {
              const el = document.querySelector(sel)
              if (!el) return null
              const r = el.getBoundingClientRect()
              return r.height === 0 && r.width === 0 ? null : r.bottom + window.scrollY
            }
            return {
              h: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
              w: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
              vh: window.innerHeight,
              vw: window.innerWidth,
              titleBottom: bottom('main h1'),
              actionsBottom: bottom('[data-page-actions]'),
              kpiBottom: bottom('main .kpi'),
              /* WHEN THE PAGE SCROLLS SIDEWAYS, NAME THE CONTAINER THAT LEAKS.

                 The first version of this reported the widest ELEMENT, which was wrong in a
                 way worth remembering: a 934px <tr> inside `DataTable`'s own `overflow-auto`
                 region is wide and entirely harmless — that region is bordered, focusable and
                 named, so a reader can SEE it scroll. Reporting it sent the diagnosis at the
                 tables when several of the real culprits were SVG charts.

                 What actually makes the PAGE scroll is a box whose content is wider than
                 itself and whose `overflow-x` is `visible`, so the excess escapes upward
                 instead of being clipped or scrolled. Report the OUTERMOST of those: fix the
                 container nearest the top and everything under it stops leaking. */
              widest: (() => {
                const leaks: { sel: string; over: number; depth: number }[] = []
                for (const el of Array.from(document.querySelectorAll('main, main *'))) {
                  const over = el.scrollWidth - el.clientWidth
                  if (over <= 1 || el.clientWidth === 0) continue
                  if (getComputedStyle(el).overflowX !== 'visible') continue
                  let depth = 0
                  for (let n: Element | null = el; n; n = n.parentElement) depth++
                  const id = el.id ? `#${el.id}` : ''
                  const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''
                  leaks.push({ sel: `${el.tagName.toLowerCase()}${id}${cls}`, over: Math.round(over), depth })
                }
                if (!leaks.length) return null
                leaks.sort((a, b) => a.depth - b.depth)
                return leaks.slice(0, 2).map((l) => `${l.sel} +${l.over}px`).join(' < ')
              })(),
            }
          })
          const belowFold = (b: number | null) => (b === null ? 0 : Math.max(0, Math.round(b - m.vh)))
          rows.push({
            route: spec.key,
            path: resolved.path,
            size: size.name,
            contentHeight: m.h,
            viewportHeight: m.vh,
            overflowY: Math.max(0, m.h - m.vh),
            overflowX: Math.max(0, m.w - m.vw),
            titleBelowFold: belowFold(m.titleBottom),
            actionsBelowFold: belowFold(m.actionsBottom),
            kpiBelowFold: belowFold(m.kpiBottom),
            titleFound: m.titleBottom !== null,
            actionsFound: m.actionsBottom !== null,
            kpiFound: m.kpiBottom !== null,
            widest: m.widest,
          })
        }
      } catch (e) {
        unreachable.push(`${spec.key} — ${(e as Error).message.split('\n')[0]}`)
      } finally {
        await page.close()
      }
    }

    for (const ctx of contexts.values()) await ctx.close()
    contexts.clear()

    const dir = join(__dirname, '..', '.viewport')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${locale}.json`), JSON.stringify({ locale, sizes: SIZES, rows, unreachable }, null, 2))

    const foldMiss = (r: Row) => Math.max(r.titleBelowFold, r.actionsBelowFold, r.kpiBelowFold)

    const report = (label: string, of: readonly Row[]) => {
      const scrolls = of.filter((r) => r.overflowY > 0).length
      const sideways = of.filter((r) => r.overflowX > 0).length
      /* THE LINE THAT MATTERS. Document height is context; a page whose action or headline
         starts below the fold is the defect the rule was written for. */
      const bad = [...of].filter((r) => foldMiss(r) > 0).sort((a, b) => foldMiss(b) - foldMiss(a))
      const lines = bad.map((r) => {
        const which = [
          r.titleBelowFold > 0 ? `title +${r.titleBelowFold}` : '',
          r.actionsBelowFold > 0 ? `action +${r.actionsBelowFold}` : '',
          r.kpiBelowFold > 0 ? `headline +${r.kpiBelowFold}` : '',
        ].filter(Boolean).join(', ')
        return `  ${String(foldMiss(r)).padStart(5)}px below the fold   ${r.route}  (${which})`
      })
      const across = [...of].filter((r) => r.overflowX > 0).sort((a, b) => b.overflowX - a.overflowX)
      const acrossLines = across.map((r) => `  ${String(r.overflowX).padStart(4)}px across   ${r.route}   ${r.widest ?? '(culprit not found)'}`)
      return [
        `${label}: ${bad.length} of ${of.length} break the FOLD rule · ${scrolls} scroll down · ${sideways} scroll sideways`,
        ...lines,
        ...(acrossLines.length ? ['  — sideways (forbidden outright) —', ...acrossLines] : []),
      ].join('\n')
    }

    const desktop = rows.filter((r) => r.size === 'desktop')
    const mobile = rows.filter((r) => r.size === 'mobile')
    const summary = [
      '',
      `VIEWPORT REPORT · locale ${locale} · ${specs.length} routes`,
      '',
      report(`desktop ${SIZES[0].width}x${SIZES[0].height}`, desktop),
      '',
      report(`mobile ${SIZES[1].width}x${SIZES[1].height}`, mobile),
      '',
      unreachable.length ? `not opened (${unreachable.length}):\n  ${unreachable.join('\n  ')}` : 'every route opened',
      '',
    ].join('\n')

    console.log(summary)
    info.annotations.push({ type: 'viewport', description: summary })

    /* THE ONE HARD ASSERTION, AND IT IS ABOUT THE SPEC ITSELF. Every page in this product
       renders a <PageHeader>, so `main h1` must resolve nearly everywhere; if it stops
       resolving — a markup change, a renamed wrapper — the fold numbers above silently
       become zeroes and this spec turns into a rubber stamp. Fail here instead. */
    const titled = rows.filter((r) => r.titleFound).length
    expect(titled, 'the fold selectors matched nothing — this report is measuring air').toBeGreaterThan(rows.length * 0.8)
  })
})

// ── the Market holds the fold (plan §3.6; W2-L3, BUILD-SPEC §3.3 "Layout") ────────────────

type ListExpectation = 'rows' | 'any'

type WorkspaceRoute = {
  key: string
  /** Locale-less path, built with the routes' own helpers (never retyped). */
  path: string
  /** The seeded email the route is opened as — named per entry: the Market draws by seat. */
  seat: string
  /** The regions the seat is drawn (`capacity` for a seat that buys; `mine` for every seat). */
  regions: ('capacity' | 'mine')[]
  /** Selectors that must match a VISIBLE element ending inside the first screen at 1440×810. */
  markers: string[]
  /** The same at 390×760, where the regions stack and the document may scroll. */
  mobile: string[]
  /** What "Your transfers" must hold: `rows` — a table (its scroll region is then checked);
   *  `any` — a table or its one-sentence empty state, whichever the seat's data gives. */
  mine: ListExpectation
}

/** The Market by seat, and what each must show in the first screen.
 *
 *  Every route here exists ON THE SEED (the gate scenario the run resets to: the demo set, Round 3
 *  · Stage 3). The Market draws what the seat can do (lib/queries/market/workspace.ts `marketPlan`):
 *
 *    · Anadolu Enerji's Buyer on openai_gc (the one `rfq` instrument): the capacity region with
 *      its one sentence and "Ask for prices"; "Your transfers" is a table or its one sentence (the
 *      demo set seeds no open request);
 *    · the same seat on azure_ptu (posted since Round 3 · Stage 5): the capacity region says how
 *      it trades and lists the offers, Northwind's with its Buy;
 *    · Anadolu Enerji's Seller: "Sell capacity" in the header, no capacity region, its rows (its
 *      TRY offer and the TR↔TR match);
 *    · Northwind's Trader (sells and buys): "Sell capacity" AND the capacity region, its rows;
 *    · the Northwind owner (no grant): one line naming who acts, then its rows;
 *    · the owner's Money view: the ledger table or its one sentence. */
export const WORKSPACE_ROUTES: WorkspaceRoute[] = [
  {
    key: 'market · buyer · request',
    path: withQuery(routes.market.root, { i: 'openai_gc' }),
    seat: WALKTHROUGH.users.anadoluEnerjiBuyer,
    regions: ['capacity', 'mine'],
    markers: ['main h1', '[data-instrument-select]', '[data-ask-prices]', '[data-blotter-tabs]', '[data-workspace-region]'],
    mobile: ['main h1', '[data-instrument-select]', '[data-ask-prices]'],
    mine: 'any',
  },
  {
    key: 'market · buyer · posted',
    path: withQuery(routes.market.root, { i: 'azure_ptu' }),
    seat: WALKTHROUGH.users.anadoluEnerjiBuyer,
    regions: ['capacity', 'mine'],
    markers: ['main h1', '[data-instrument-select]', '[data-capacity-how="posted"]', '[data-buy]', '[data-blotter-tabs]', '[data-workspace-region]'],
    mobile: ['main h1', '[data-instrument-select]', '[data-capacity-how="posted"]'],
    mine: 'any',
  },
  {
    key: 'market · seller',
    path: routes.market.root,
    seat: WALKTHROUGH.users.anadoluEnerjiSigning,
    regions: ['mine'],
    markers: ['main h1', '[data-page-actions]', '[data-blotter-tabs]', '[data-blotter] tbody tr:first-child', '[data-workspace-region]'],
    mobile: ['main h1', '[data-page-actions]', '[data-blotter-tabs]', '[data-blotter] tbody tr:first-child'],
    mine: 'rows',
  },
  {
    key: 'market · trader',
    path: routes.market.root,
    seat: WALKTHROUGH.users.northwindTrader,
    regions: ['capacity', 'mine'],
    markers: ['main h1', '[data-page-actions]', '[data-instrument-select]', '[data-blotter-tabs]', '[data-workspace-region]'],
    mobile: ['main h1', '[data-page-actions]', '[data-instrument-select]'],
    mine: 'rows',
  },
  {
    key: 'market · owner',
    path: routes.market.root,
    seat: WALKTHROUGH.users.northwindOwner,
    regions: ['mine'],
    markers: ['main h1', '[data-market-authority]', '[data-blotter-tabs]', '[data-blotter] tbody tr:first-child', '[data-workspace-region]'],
    mobile: ['main h1', '[data-market-authority]', '[data-blotter-tabs]'],
    mine: 'rows',
  },
  {
    key: 'market · money',
    path: routes.market.view('money'),
    seat: WALKTHROUGH.users.northwindOwner,
    regions: ['mine'],
    markers: ['main h1', '[data-blotter-tabs]', '[data-money]', '[data-workspace-region]'],
    mobile: ['main h1', '[data-blotter-tabs]', '[data-money]'],
    mine: 'any',
  },
]

/** The phone's chrome, measured against the plan's budget (ui-rules §2 "The fold"):
 *  760 − header 57 − bottom bar 56 − the browser's bottom inset 34 = 613px of first screen.
 *  The test browser reports `env(safe-area-inset-bottom)` as 0, so the bar's top is measured,
 *  and a marker that is not docked must still clear the 34px a real phone's inset would take;
 *  a DOCKED action (PageHeader `dock`: `max-md:fixed max-md:bottom-[calc(3.5rem+env(safe-area-
 *  inset-bottom)+0.5rem)]`) moves with the inset by construction, so it is held to the bar. */
const MOBILE_BAR = 56
const MOBILE_INSET = 34

/** The rail's two states, set through the stock cookie components/ui/sidebar.tsx:27 writes
 *  and components/app/shell-data.ts reads — the fold must hold with the rail open AND
 *  collapsed, because the reader chooses which, not us. */
const RAIL = [
  { name: 'rail open', cookie: 'true' },
  { name: 'rail collapsed', cookie: 'false' },
] as const

test.describe('the Market holds the fold', () => {
  test.skip(WORKSPACE_ROUTES.length === 0, 'no workspace yet')
  test.describe.configure({ timeout: 10 * 60_000 })

  test('what each seat is drawn is in the first screen, at both sizes, rail open and collapsed', async ({ browser }, info) => {
    const locale = info.project.name === 'tr' ? 'tr' : 'en'
    try {
      for (const route of WORKSPACE_ROUTES) {
        const ctx = await contextFor(browser, route.seat)
        const page = await ctx.newPage()
        try {
          for (const size of SIZES) {
            for (const rail of RAIL) {
              const at = `${route.key} · ${size.name} · ${rail.name} · ${locale}`
              await ctx.addCookies([{ name: 'sidebar_state', value: rail.cookie, url: baseURL() }])
              await page.setViewportSize({ width: size.width, height: size.height })
              const res = await page.goto(`/${locale}${route.path}`, { waitUntil: 'domcontentloaded' })
              expect.soft(res?.status(), `${at}: the page answers 200`).toBe(200)
              await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})

              const markers = size.name === 'mobile' ? route.mobile : route.markers
              const m = await page.evaluate((markers) => {
                const visible = (el: Element) => {
                  if (el.closest('[hidden]')) return false
                  const r = el.getBoundingClientRect()
                  return r.width > 0 && r.height > 0
                }
                const nameOf = (el: Element) =>
                  (el.getAttribute('aria-label') ??
                    (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
                  ).trim()
                /* A marker that moves with the viewport: sticky, or docked (`position: fixed`,
                   the header action below md — PageHeader `dock`). */
                const isSticky = (el: Element) => {
                  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
                    const p = getComputedStyle(n).position
                    if (p === 'sticky' || p === 'fixed') return true
                  }
                  return false
                }
                const regions = Array.from(document.querySelectorAll('[data-workspace-region]')) as HTMLElement[]
                /* "Your transfers" and what fills it: DataTable's scroll region — the bordered,
                   focusable, NAMED box a reader can see scroll — or, with no rows, the sentence. */
                const list = (sel: string) => {
                  const host = document.querySelector(sel) as HTMLElement | null
                  if (!host) return null
                  const scroller = host.querySelector('[role="region"][tabindex="0"]') as HTMLElement | null
                  const regionEl = host.closest('[data-workspace-region]') as HTMLElement | null
                  const sr = scroller?.getBoundingClientRect()
                  const rr = regionEl?.getBoundingClientRect()
                  return {
                    table: !!host.querySelector('table'),
                    text: (host.innerText ?? '').trim().length,
                    scroller: scroller
                      ? {
                          overflowY: getComputedStyle(scroller).overflowY,
                          name: nameOf(scroller),
                          clientHeight: scroller.clientHeight,
                          contained: !!sr && !!rr && sr.bottom <= rr.bottom + 1 && sr.top >= rr.top - 1,
                        }
                      : null,
                  }
                }
                const bar = document.querySelector('nav[data-testid="bottom-bar"]')
                const barRect = bar && visible(bar) ? bar.getBoundingClientRect() : null
                return {
                  vh: window.innerHeight,
                  vw: window.innerWidth,
                  scrollHeight: document.documentElement.scrollHeight,
                  scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
                  barTop: barRect ? barRect.top + window.scrollY : null,
                  markers: markers.map((sel) => {
                    const el = Array.from(document.querySelectorAll(sel)).find(visible)
                    return { sel, bottom: el ? el.getBoundingClientRect().bottom + window.scrollY : null, sticky: el ? isSticky(el) : false }
                  }),
                  regions: regions.map((el) => ({
                    name: el.getAttribute('data-workspace-region') ?? '',
                    tag: el.tagName.toLowerCase(),
                    label: nameOf(el),
                    hiddenAttr: el.hasAttribute('hidden'),
                    display: getComputedStyle(el).display,
                    clientHeight: el.clientHeight,
                    offers: !!el.querySelector('[data-offers]'),
                  })),
                  mine: list('[data-blotter]'),
                }
              }, markers)

              // Every marker FOUND — a fold check that cannot find what it measures is measuring air.
              for (const mk of m.markers) expect.soft(mk.bottom, `${at}: ${mk.sel} is on the page and displayed`).not.toBeNull()

              // Every region is a named <section> (a landmark a screen reader can jump to), and
              // exactly the seat's regions are drawn.
              expect.soft(m.regions.map((r) => r.name).sort(), `${at}: the regions this seat is drawn`).toEqual([...route.regions].sort())
              for (const r of m.regions) {
                expect.soft(r.tag, `${at}: region ${r.name} is a <section>`).toBe('section')
                expect.soft(r.label, `${at}: region ${r.name} is named`).not.toBe('')
                expect.soft(r.hiddenAttr, `${at}: region ${r.name} never carries the hidden attribute`).toBe(false)
                expect.soft(r.display, `${at}: region ${r.name} is displayed at every width`).not.toBe('none')
              }

              if (size.name === 'desktop') {
                for (const mk of m.markers) {
                  if (mk.bottom !== null) expect.soft(mk.bottom, `${at}: ${mk.sel} ends inside the first screen (${m.vh}px)`).toBeLessThanOrEqual(m.vh)
                }
                /* One screen, literally: the document does not scroll. The anti-tautology is
                   what follows — a clipped box also "does not scroll", so the regions must have
                   real height and the list must scroll INSIDE itself, as a named region. */
                expect.soft(m.scrollHeight, `${at}: the document does not scroll`).toBeLessThanOrEqual(m.vh + 1)
                for (const r of m.regions) {
                  const floor = r.name === 'mine' ? 240 : r.offers ? 160 : 40
                  expect.soft(r.clientHeight, `${at}: region ${r.name} has room (≥${floor}px)`).toBeGreaterThanOrEqual(floor)
                }
                const got = m.mine
                expect.soft(got, `${at}: "Your transfers" is on the page`).not.toBeNull()
                if (got) {
                  if (route.mine === 'rows') expect.soft(got.table, `${at}: "Your transfers" lists rows on the seed`).toBe(true)
                  if (got.table) {
                    expect.soft(got.scroller, `${at}: the rows sit in DataTable's scroll region`).not.toBeNull()
                    if (got.scroller) {
                      expect.soft(['auto', 'scroll'], `${at}: the list scrolls inside itself (overflow-y ${got.scroller.overflowY})`).toContain(got.scroller.overflowY)
                      expect.soft(got.scroller.name, `${at}: its scroll region is NAMED`).not.toBe('')
                      expect.soft(got.scroller.clientHeight, `${at}: its scroll region has height`).toBeGreaterThan(0)
                      expect.soft(got.scroller.contained, `${at}: its scroll region ends inside the region`).toBe(true)
                    }
                  } else {
                    // No rows: one sentence (ui-rules §7), never an empty box.
                    expect.soft(got.text, `${at}: "Your transfers" shows its empty state`).toBeGreaterThan(0)
                  }
                }
              } else {
                /* Sideways is forbidden outright (ui-rules §2). Below md the regions STACK and
                   the document may scroll; the markers named for a phone are in the first
                   screen, above the bottom bar (the docked action is held to the bar itself). */
                expect.soft(Math.max(0, m.scrollWidth - m.vw), `${at}: nothing scrolls sideways`).toBeLessThanOrEqual(1)
                expect.soft(m.barTop, `${at}: the bottom bar is displayed`).not.toBeNull()
                const barTop = m.barTop ?? m.vh - MOBILE_BAR
                for (const mk of m.markers) {
                  if (mk.bottom === null) continue
                  const limit = mk.sticky ? barTop : barTop - MOBILE_INSET
                  expect.soft(mk.bottom, `${at}: ${mk.sel} ends above the bottom bar${mk.sticky ? '' : ' and the phone inset'} (${Math.round(limit)}px)`).toBeLessThanOrEqual(limit)
                }
              }
            }
          }
        } finally {
          await page.close()
        }
      }
    } finally {
      for (const ctx of contexts.values()) await ctx.close()
      contexts.clear()
    }
  })
})
