/* THE PAGE CENSUS (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.1, BUILD-SPEC-W3-7 V25).

   The plan took the product from 115 pages to 43 (plan §3.1, its rows sum to 42: one slot of
   slack). After Wave 6 the tree serves 46 counted pages: the plan's 42 plus FOUR named additions,
   each decided after the 24 Sep plan. This test holds that line, from the tree itself:

     1. COUNT. Every `page.tsx` under `app/[locale]/` counts, except
          · EXEMPT — the catch-all 404 (`[...rest]`), `dev/**` and Test tools (`(staff)/admin/tools`),
            each of which answers not-found in production;
          · FORWARDERS — `(auth)/reset` (SEC-003, legacy reset links) and `market/evidence/[packId]`
            (a 308 to its transfer's sheet since W2-L5), each of which answers only a redirect or
            one not-found sentence (checked below).
        `pages − additions ≤ PAGE_CEILING (51)` and `additions ≤ ADDITIONS_MAX (4)`, each addition
        carrying its decision. The census is pinned at 55 (with /contact, Round 3 · Stage 6, the
        weekly prices email's two link pages, Round 4 · Part 2, and the four legal pages, Round 4 · Part 3):
        a page that goes lowers it here.
        (`app/r/[id]`, the printed report, is outside the locale and not a page of the product's
        menus — golden-pinned, exempt everywhere.)
     2. EVERY PAGE HAS A ROUTE. Every counted page file is a page spec `lib/routes.ts` emits
        (e2e/routes.ts `buildRoutes()`), and every emitted page spec has a file — so a page cannot
        arrive without a route key, and a key cannot outlive its page.
     3. COVERAGE (W7-L2's registry, `e2e/budgets.ts`). Every emitted page spec has exactly one
        `PAGE_BUDGETS` row whose census matches the file's class (page, addition, exempt), every
        `variant: 'sheet'` spec has one `census: 'sheet'` row, every row names an emitted key, every
        addition cites its decision, and at most nine rows loosen a budget (`override`; six until 12 Oct
        2026, pending the founder's line). A
        `BUDGET_DEBT` row of the `unmeasured` kind (a row the gate seed gives no id) is ceiling 0,
        debt 1, says why, and names a row whose path waits on the seed.
     4. NEGATIVE CONTROL: one extra synthetic page makes the count fail. */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ADDITIONS_MAX, BUDGET_DEBT, OVERRIDE_MAX, PAGE_BUDGETS, PAGE_CEILING, registryProblems, seatCode, type DebtRow, type PageBudget } from '@/e2e/budgets'
import { ROUTES, type RouteSpec } from '@/e2e/routes'
import { read } from '../helpers/perimeter'

const ROOT = process.cwd()
const BASE = 'app/[locale]/'

/* PAGE_CEILING (51 since 12 Oct 2026; 47 earlier that day; 45 since 9 Oct 2026; 43 before, plan §3.1: its rows sum to 42) and ADDITIONS_MAX (4, V25: `/mfa`,
   `/account/security`, `/account/confirm`, `/index/series/[id]`) are e2e/budgets.ts's. */
/** V25: the tree after Wave 6 (46). A page that goes lowers this; a page that comes needs a decision.
 *  47 since 29 Sep 2026: `/verify/[token]`, the applicant's email confirmation link — founder
 *  decision 29 Sep 2026 (option A; SECURITY-R1 hand-off SEC-L2). It is an ordinary page, the plan's
 *  one slot of slack under PAGE_CEILING (43 without the additions), not a fifth addition.
 *  48 since 9 Oct 2026: `/series`, Prices (`routes.prices`) — founder line, 9 Oct 2026: "charts
 *  reachable in ≤2 clicks" (Round 3 · Stage 2; e2e/budgets.ts P09l). PAGE_CEILING rose 43 → 45 with
 *  the same line. 49 since 10 Oct 2026: `/contact` (Round 3 · Stage 6, lane B; plan Part 5a; e2e/budgets.ts
 *  P09c) — the second page the same founder line allowed: Contact us, Join the waitlist, and an AI
 *  provider's enrolment (founder, 10 Oct 2026). 51 since 12 Oct 2026: `/subscribe/[token]` and
 *  `/unsubscribe/[token]`, the weekly prices email's double opt-in link and stop link (Round 4 ·
 *  Part 2, L-PRICES; e2e/budgets.ts P07s, P07u) — founder line, 11 Oct 2026: the Round 4 plan's
 *  approval ("the weekly prices email is built now"; "the page ceiling: 45 → 47 (prices pages,
 *  Part 2)"). PAGE_CEILING rose 45 → 47 with the same line. 55 since 12 Oct 2026: the four legal
 *  pages, `/legal/{privacy,terms,cookies,kvkk}` (Round 4 · Part 3 · Stage A, L11; e2e/budgets.ts P08p,
 *  P08t, P08c, P08k; CONNECT LIST row 38) — founder line, 11 Oct 2026: the same plan approval ("the page
 *  ceiling: 45 → 47 (prices pages, Part 2) → 51 (legal pages, Part 3)"; F3). PAGE_CEILING rose 47 → 51
 *  with the same line. */
const CENSUS_AT_W7 = 55

const EXEMPT: readonly { match: (file: string) => boolean; name: string; why: string }[] = [
  { name: '[...rest]', match: (f) => f === `${BASE}[...rest]/page.tsx`, why: 'the catch-all not-found page' },
  { name: 'dev/**', match: (f) => f.startsWith(`${BASE}dev/`), why: 'the component gallery and the reference wall: notFound() in production' },
  { name: '(staff)/admin/tools', match: (f) => f === `${BASE}(staff)/admin/tools/page.tsx`, why: 'Test tools: 404 in production before anything is read (V32, SEC-016)' },
]

const FORWARDERS: readonly { file: string; key: string; why: string }[] = [
  { file: `${BASE}(auth)/reset/page.tsx`, key: 'auth.resetLegacy', why: 'SEC-003: a reset link minted before SECURITY-R1 lands on the form, or on the expired sentence' },
  { file: `${BASE}(customer)/market/evidence/[packId]/page.tsx`, key: 'market.evidence', why: 'W2-L5: a pack answers 308 to its transfer sheet; anything else is the not-found sentence' },
]

export const ADDITIONS: readonly { file: string; key: string; decision: string }[] = [
  { file: `${BASE}(auth)/mfa/page.tsx`, key: 'auth.mfa', decision: 'V19: step 2 of sign-in; founder D2 (two-step is required) and SEC-011 supersede plan §4.1' },
  { file: `${BASE}account/security/page.tsx`, key: 'account.security', decision: 'SEC-036: every seat, staff included, has its own sign-in and security page' },
  { file: `${BASE}account/confirm/page.tsx`, key: 'account.confirm', decision: 'SEC-036: the step-up confirmation' },
  { file: `${BASE}(index)/index/series/[id]/page.tsx`, key: 'index.series', decision: 'A6 §0.3.1, V32: a series stays a page because it hosts the chart workspace' },
]

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

const PAGE_FILES = walk(join(ROOT, 'app', '[locale]')).filter((f) => f.endsWith('/page.tsx'))

type Census = { counted: string[]; additions: string[]; forwarders: string[]; exempt: string[] }

/** The census of a list of page files. */
export function census(files: readonly string[]): Census {
  const exempt = files.filter((f) => EXEMPT.some((e) => e.match(f)))
  const forwarders = files.filter((f) => FORWARDERS.some((x) => x.file === f))
  const counted = files.filter((f) => !exempt.includes(f) && !forwarders.includes(f))
  const additions = counted.filter((f) => ADDITIONS.some((a) => a.file === f))
  return { counted, additions, forwarders, exempt }
}

/** What breaks the ceiling, as sentences (empty when the census holds). */
export function censusFindings(c: Census): string[] {
  const out: string[] = []
  if (c.counted.length - c.additions.length > PAGE_CEILING) out.push(`${c.counted.length - c.additions.length} pages (additions aside) > ${PAGE_CEILING}`)
  if (c.additions.length > ADDITIONS_MAX) out.push(`${c.additions.length} additions > ${ADDITIONS_MAX}`)
  if (c.counted.length > CENSUS_AT_W7) out.push(`${c.counted.length} counted pages > ${CENSUS_AT_W7}: a new page needs a decision, never a quiet slot`)
  return out
}

/** A page file's URL: route groups dropped, `[x]` → `:x`. */
function urlOf(file: string): string {
  const segs = file
    .slice(BASE.length)
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter((s) => s !== '' && !/^\(.*\)$/.test(s))
    .map((s) => (/^\[.+\]$/.test(s) ? `:${s.slice(1, -1)}` : s))
  return `/${segs.join('/')}`
}

/** Segment-wise equality where a `:name` on either side is any one segment. */
function samePath(a: string, b: string): boolean {
  const x = a.split('/').filter(Boolean)
  const y = b.split('/').filter(Boolean)
  return x.length === y.length && x.every((s, i) => s === y[i] || s.startsWith(':') || y[i]!.startsWith(':'))
}

/** The page specs e2e/routes.ts emits (§6.1 rule 2): served in the locale, and not skipped (a
 *  download handler, a query-state builder, the dev surfaces), a CSV handler, a retired key or a
 *  query state. */
const PAGE_SPECS: RouteSpec[] = ROUTES.filter((s) => s.locale === 'both' && !s.skip && !s.variant && !s.handler && !s.retired)
const SHEET_SPECS: RouteSpec[] = ROUTES.filter((s) => s.variant === 'sheet')
/** The page file that serves a spec: the catch-all never, and a static segment before a dynamic
 *  one (`/series/:id` is not `/method`). */
const fileOf = (spec: RouteSpec) => {
  const path = spec.path.split('?')[0]!
  const wild = (f: string) => urlOf(f).split('/').filter((x) => x.startsWith(':')).length
  return PAGE_FILES.filter((f) => !f.includes('[...') && samePath(urlOf(f), path)).sort((a, b) => wild(a) - wild(b))[0]
}

/** Comment-blanked source, so a rule quoted in prose is not a hit. */
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

describe('the page census (V25: 46 pages + the SEC-L2 confirmation page + Prices + Contact + the two prices email links + the four legal pages, 4 additions, 2 forwarders)', () => {
  const c = census(PAGE_FILES)

  it('pages − additions ≤ PAGE_CEILING (51), additions ≤ 4, and the census is the one counted', () => {
    expect(censusFindings(c)).toEqual([])
    expect(c.counted.length, 'counted pages (a page went: lower CENSUS_AT_W7)').toBe(CENSUS_AT_W7)
    expect(c.additions.length).toBe(ADDITIONS.length)
    expect(c.forwarders.length).toBe(FORWARDERS.length)
  })

  it('every addition, forwarder and exemption names a file that exists, and says why', () => {
    for (const a of ADDITIONS) {
      expect(PAGE_FILES, a.file).toContain(a.file)
      expect(a.decision.length, `${a.key}: an addition cites its decision`).toBeGreaterThan(0)
    }
    for (const f of FORWARDERS) expect(PAGE_FILES, f.file).toContain(f.file)
    for (const e of EXEMPT) expect(PAGE_FILES.some(e.match), `${e.name}: a stale exemption`).toBe(true)
  })

  it.each(FORWARDERS.map((f) => [f.file]))('%s answers only a redirect or one not-found sentence', (file) => {
    const src = code(file)
    expect(src, 'it redirects').toMatch(/\b(permanentRedirect|redirect)\(/)
    const drawn = new Set([...src.matchAll(/<([A-Z][\w.]*)/g)].map((m) => m[1]!))
    const frames = new Set(['AuthCard', 'MarketFrame', 'EmptyState'])
    expect([...drawn].filter((t) => !frames.has(t)), 'nothing but its frame and the sentence').toEqual([])
    expect(drawn.has('EmptyState'), 'the one sentence').toBe(true)
  })

  it.each([[`${BASE}(staff)/admin/tools/page.tsx`], [`${BASE}dev/components/page.tsx`], [`${BASE}dev/reference/page.tsx`]])('%s answers not-found in production', (file) => {
    expect(code(file)).toMatch(/if \((isProductionEnv\(\)|process\.env\.NODE_ENV === 'production')\) notFound\(\)/)
  })

  it('every counted page and forwarder is a page spec lib/routes.ts emits, and every page spec has its file', () => {
    const served = [...c.counted, ...c.forwarders, `${BASE}(staff)/admin/tools/page.tsx`]
    const noKey = served.filter((f) => !PAGE_SPECS.some((s) => samePath(urlOf(f), s.path.split('?')[0]!)))
    expect(noKey, 'a page without a route key').toEqual([])
    const noFile = PAGE_SPECS.filter((s) => !fileOf(s)).map((s) => `${s.key} ${s.path}`)
    expect(noFile, 'a route key without a page').toEqual([])
    for (const a of ADDITIONS) expect(fileOf(PAGE_SPECS.find((s) => s.key === a.key)!), a.key).toBe(a.file)
    for (const f of FORWARDERS) expect(fileOf(PAGE_SPECS.find((s) => s.key === f.key)!), f.key).toBe(f.file)
  })

  it('the count bites (negative control): one extra page fails it', () => {
    const extra = census([...PAGE_FILES, `${BASE}(customer)/register/extra/page.tsx`])
    expect(censusFindings(extra).length).toBeGreaterThan(0)
    expect(censusFindings(census([...PAGE_FILES, `${BASE}dev/extra/page.tsx`])), 'an exempt page is not counted').toEqual([])
  })

  /* 45 since 9 Oct 2026 (founder line: "charts reachable in ≤2 clicks"): `/series` and `/contact`.
     47 since 12 Oct 2026 (founder line, 11 Oct 2026, the Round 4 plan's approval: "the page ceiling:
     45 → 47 (prices pages, Part 2)"): `/subscribe/[token]` and `/unsubscribe/[token]`.
     51 since 12 Oct 2026 (the same approval, Part 3 · L11: "→ 51 (legal pages, Part 3)"; F3):
     `/legal/privacy`, `/legal/terms`, `/legal/cookies` and `/legal/kvkk`.
     Looser rows 6 → 9 since 12 Oct 2026 — orchestrator, pending the founder's line (Round 4 · Part 2,
     W2b): P02 and P04 (founder Q4's "Use a passkey" on the sign-in card) and P16d (the Departments
     experience's chip row on Reports, the Round 4 plan's Part 2, #84); e2e/budgets.ts OVERRIDE_MAX. */
  it('the ceilings are the approved ones: 51 pages, 4 additions (V25), 9 looser rows (6 until 12 Oct 2026, pending the founder)', () => {
    expect(PAGE_CEILING).toBe(51)
    expect(ADDITIONS_MAX).toBe(4)
    expect(OVERRIDE_MAX).toBe(9)
  })

  it('coverage: every page spec has one PAGE_BUDGETS row of its class, every sheet one `sheet` row (e2e/budgets.ts)', () => {
    const classOf = (s: RouteSpec): PageBudget['census'] => {
      const file = fileOf(s)
      if (!file || EXEMPT.some((e) => e.match(file)) || FORWARDERS.some((f) => f.file === file)) return 'exempt'
      return ADDITIONS.some((a) => a.file === file) ? 'addition' : 'page'
    }
    const problems: string[] = []
    for (const s of PAGE_SPECS) {
      // A page's own row; a `state` row (a seat's query on the same page) is measured, never counted.
      const rows = PAGE_BUDGETS.filter((r) => r.key === s.key && r.census !== 'state' && r.census !== 'sheet')
      if (rows.length !== 1) problems.push(`${s.key}: ${rows.length} rows`)
      else if (rows[0]!.census !== classOf(s)) problems.push(`${s.key}: census '${rows[0]!.census}', the tree says '${classOf(s)}'`)
    }
    for (const s of SHEET_SPECS.filter((x) => !x.skip)) {
      const rows = PAGE_BUDGETS.filter((r) => r.key === s.key && r.census === 'sheet' && !r.open)
      if (rows.length !== 1) problems.push(`${s.key}: ${rows.length} sheet rows`)
    }
    const emitted = new Set(ROUTES.map((s) => s.key))
    for (const r of PAGE_BUDGETS) if (!emitted.has(r.key)) problems.push(`${r.id} ${r.key}: not an emitted key`)
    for (const r of PAGE_BUDGETS.filter((x) => x.census === 'addition')) if (!r.decision) problems.push(`${r.id} ${r.key}: an addition without its decision`)
    expect(problems).toEqual([])
    expect(PAGE_BUDGETS.filter((r) => r.override).length, 'at most OVERRIDE_MAX looser rows').toBeLessThanOrEqual(OVERRIDE_MAX)
  })

  it("the registry's own checks hold, and bite on a synthetic row (negative control)", () => {
    expect(registryProblems(PAGE_BUDGETS)).toEqual([])
    const ghost = { ...PAGE_BUDGETS[0]!, id: 'P99', key: 'register.ghost' }
    expect(registryProblems([...PAGE_BUDGETS, ghost]).some((p) => p.includes('register.ghost'))).toBe(true)
  })

  /* An `unmeasured` debt row holds the journey's "cannot be measured" for a row the gate seed gives
     no id: it is never measured, so never stale, and its shape is all the registry can check. */
  it('an `unmeasured` debt row is ceiling 0, debt 1, says why, on a row that waits on the seed (negative control)', () => {
    const waits = (r: PageBudget) => Object.values(ROUTES.find((s) => s.key === r.key)?.params ?? {}).some((p) => 'query' in p)
    const row = PAGE_BUDGETS.find((r) => r.seats.length > 0 && waits(r))!
    const plain = PAGE_BUDGETS.find((r) => r.seats.length > 0 && !waits(r))!
    const held: DebtRow = { id: row.id, seat: seatCode(row.seats[0]!), measure: 'unmeasured', ceiling: 0, debt: 1, why: 'the seed holds no such row' }
    const bites = (d: DebtRow, word: string) => registryProblems(PAGE_BUDGETS, [d]).some((p) => p.includes(word))
    expect(registryProblems(PAGE_BUDGETS, [held]), 'a well-formed unmeasured row').toEqual([])
    expect(bites({ ...held, debt: 2 }, 'ceiling 0 and debt 1'), 'debt 2').toBe(true)
    expect(bites({ ...held, ceiling: 1, debt: 2 }, 'ceiling 0 and debt 1'), 'ceiling 1').toBe(true)
    expect(bites({ ...held, why: ' ' }, 'says why'), 'no why').toBe(true)
    expect(bites({ ...held, id: plain.id, seat: seatCode(plain.seats[0]!) }, 'takes no id from the seed'), 'a path that needs no seed id').toBe(true)
    for (const d of BUDGET_DEBT.filter((x) => x.measure === 'unmeasured')) expect([d.ceiling, d.debt], `${d.id} · ${d.seat}`).toEqual([0, 1])
  })
})
