/* EVERY SHEET IS SWEPT (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.5).

   A sheet no sweep opens is a page that can grow back unseen. So:

     1. Every sheet kind NAMED IN SOURCE — `sheet: '<kind>'`, `.sheet('<kind>'`,
        `<RouteSheet kind="<kind>"`, or a string in a sheet-kind list (`const *SHEET*_ = [...]`:
        `ITEM_SHEET_KINDS`, `GOVERNANCE_SHEETS`, …, since a dispatcher that reads its kind from a
        list names every kind there) in app/** and components/** — has a `VARIANTS` row in
        e2e/routes.ts whose path carries `sheet=<kind>`. NOT_URL_SHEETS is the only exception by
        design: the bell, opened client-side and measured by a click.
     2. Every such variant has a `PAGE_BUDGETS` row with `census: 'sheet'` (e2e/budgets.ts, W7-L2).

   W7 reads the `VARIANTS` keys and never invents them (w7-hold-line.md §1). A kind the tree names
   that no variant opens yet is SHEET_DEBT: named, owned (the W6 fix round adds its row to
   e2e/routes.ts with a seeded id), and it can only shrink — a row whose kind is now swept, or no
   longer named, fails until it is deleted. */
import { describe, expect, it } from 'vitest'

import { PAGE_BUDGETS } from '@/e2e/budgets'
import { ROUTES } from '@/e2e/routes'
import { read, repoFiles } from '../helpers/perimeter'

/** Sheets that are not a URL: opened client-side, measured by a click (budgets.spec). */
const NOT_URL_SHEETS: readonly { kind: string; why: string }[] = [{ kind: 'bell', why: 'the inbox sheet, opened by [data-inbox-trigger]; it has no ?sheet= of its own' }]

/** Kinds the tree names that no VARIANTS row opens. 23 at W7 start (26 Sep 2026; docs/debt-register.md
 *  #73); EMPTY since 12 Oct 2026 (Round 4 · Part 2, W2b, lane L-GATE): every one of them is a
 *  `VARIANTS` row in e2e/routes.ts (`SHEET_DEBT_PAID`) with its `PAGE_BUDGETS` row in e2e/budgets.ts,
 *  the record sheets on rows the gate seed carries (db/seed/gate-exhibits.ts for the three nothing
 *  else seeds: an appeal, a lift, a terms check). The machinery stays, so a kind can still be named
 *  here with its owner — and it only shrinks. Exported for tests/perimeter/debt-register.test.ts. */
export const SHEET_DEBT: readonly { kind: string; where: string }[] = []

/** The debt this file started from (W7), and the most it may ever hold again. */
const SHEET_DEBT_AT_W7 = 23

/** Comment-blanked source. */
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

/** The sheet kinds one source names: a literal at a call site, or a string in a sheet-kind list. */
export function kindsIn(src: string): string[] {
  const named = [...src.matchAll(/\bsheet:\s*['"]([\w-]+)['"]|\.sheet\(\s*['"]([\w-]+)['"]|<RouteSheet\b[^>]*?\bkind=["']([\w-]+)["']/g)].map((m) => (m[1] ?? m[2] ?? m[3])!)
  const listed = [...src.matchAll(/\bconst\s+[A-Z_]*SHEET[A-Z_]*\s*(?::[^=]*)?=\s*\[([^\]]*)\]/g)].flatMap((m) => [...m[1]!.matchAll(/['"]([\w-]+)['"]/g)].map((x) => x[1]!))
  return [...named, ...listed]
}

/* lib/routes.ts too: the index builders moved there from components/index/hrefs.ts (#70), and a
   page that opens a sheet through `routes.*` names its kind only in the builder. */
const SOURCE = [
  ...repoFiles(['app', 'components'], ['.ts', '.tsx']).filter((f) => !f.startsWith('components/ui/') && !f.startsWith('app/[locale]/dev/')),
  'lib/routes.ts',
]
const NAMED = new Map<string, string[]>()
for (const f of SOURCE) for (const k of kindsIn(code(f))) NAMED.set(k, [...(NAMED.get(k) ?? []), f])

const SHEET_VARIANTS = ROUTES.filter((s) => s.variant === 'sheet')
/** The kinds a variant opens: its path's `sheet=` value. */
const sweptKind = (kind: string) => SHEET_VARIANTS.some((s) => new RegExp(`[?&]sheet=${kind.replace(/-/g, '\\-')}(&|$)`).test(s.path))


describe('every sheet is swept (w7-hold-line.md §6.5)', () => {
  it('finds the sheets the tree names (the scan is not empty)', () => {
    expect(NAMED.size).toBeGreaterThan(25)
    for (const k of ['transfer', 'request', 'verify', 'org', 'day', 'rule']) expect(NAMED.has(k), k).toBe(true)
  })

  it('every kind named in source has a VARIANTS row whose path carries sheet=<kind>', () => {
    const debt = new Set(SHEET_DEBT.map((d) => d.kind))
    const exempt = new Set(NOT_URL_SHEETS.map((d) => d.kind))
    const missing = [...NAMED.keys()].filter((k) => !sweptKind(k) && !debt.has(k) && !exempt.has(k)).map((k) => `${k} (${NAMED.get(k)!.join(', ')})`)
    expect(missing).toEqual([])
  })

  it('SHEET_DEBT only shrinks: each row is still named and still not swept', () => {
    for (const d of SHEET_DEBT) {
      expect(NAMED.has(d.kind), `${d.kind}: no longer named in source — delete the row`).toBe(true)
      expect(sweptKind(d.kind), `${d.kind}: swept now — delete the row`).toBe(false)
    }
    expect(SHEET_DEBT.length, 'the debt W7 found').toBeLessThanOrEqual(SHEET_DEBT_AT_W7)
    expect(SHEET_DEBT, 'paid in Round 4 · Part 2 (#73): a new unswept kind gets its VARIANTS row, not a debt row').toEqual([])
  })

  it('every sheet variant has one PAGE_BUDGETS row with census "sheet" (e2e/budgets.ts)', () => {
    const unbudgeted = SHEET_VARIANTS.filter((s) => !s.skip && PAGE_BUDGETS.filter((r) => r.key === s.key && r.census === 'sheet' && !r.open).length !== 1).map((s) => s.key)
    expect(unbudgeted).toEqual([])
    // The bell, the one sheet that is not a URL, is measured by a click (NOT_URL_SHEETS).
    expect(PAGE_BUDGETS.some((r) => r.census === 'sheet' && r.open), 'the bell has its row').toBe(true)
  })

  it('the scan bites (negative control)', () => {
    expect(kindsIn("withQuery(here, { sheet: 'ghost' })")).toEqual(['ghost'])
    expect(kindsIn("routes.market.sheet('ghost', id)")).toEqual(['ghost'])
    expect(kindsIn('<RouteSheet open kind="ghost">')).toEqual(['ghost'])
    expect(kindsIn("export const GHOST_SHEET_KINDS = ['ghost', 'spook'] as const")).toEqual(['ghost', 'spook'])
    expect(kindsIn("const RULES_FOLDS = ['earlier', 'api'] as const"), 'a fold list is not a sheet list').toEqual([])
    expect(sweptKind('ghost')).toBe(false)
    expect(sweptKind('transfer')).toBe(true)
  })
})
