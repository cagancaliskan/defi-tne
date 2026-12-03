/* A RETIRED URL NEVER STOPS ANSWERING (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.6, plan §8
   "Links keep working").

   Every page the simplification retired answers 308 through a `RETIRED` row (lib/routes.ts), and
   people hold those old addresses in bookmarks, mails and audit rows. So the table only grows:

     1. Every `from` in `retired.golden.json` (written from `RETIRED` at W7 start: 99 rows) is still
        a row. Deleting one is a link that breaks.
     2. Every `to`, followed through further rows, lands on a path `lib/routes.ts` emits, with no
        loop and at most TWO hops (W2-L3 wanted one; two is the ceiling).
     3. A new row is allowed, and is appended to the golden in the same change: the test names it
        until it is.

   Matching is Next's: a row's `from` is a path pattern (`:name(regex)` keeps its constraint, a bare
   `:name` is one segment) matched against the PATHNAME; the query in `to` is carried, never matched. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ROUTES } from '@/e2e/routes'
import { pathOf, RETIRED } from '@/lib/routes'

type Row = { from: string; to: string }

const GOLDEN = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'perimeter', 'retired.golden.json'), 'utf8')) as { from: string[] }
const MAX_HOPS = 2

/** A row's `from` as an anchored regex over a pathname (path-to-regexp's reading of the string). */
export function fromPattern(from: string): RegExp {
  let out = ''
  let at = 0
  for (const m of from.matchAll(/:([A-Za-z_]\w*)(?:\(((?:[^()]|\([^()]*\))*)\))?/g)) {
    out += from.slice(at, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out += `(?:${m[2] ?? '[^/]+'})`
    at = (m.index ?? 0) + m[0].length
  }
  out += from.slice(at).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${out}$`)
}

/** A concrete pathname for a `to`: every `:name` placeholder becomes a uuid-shaped value, which
 *  satisfies every constraint a row puts on an id; a date constraint gets a date. */
function concrete(to: string): string {
  return pathOf(to).replace(/:([A-Za-z_]\w*)/g, (_m, name: string) => (name === 'week' || name === 'date' ? '2026-08-31' : '00000000-0000-4000-8000-000000000001'))
}

/** Segment-wise equality where a `:name` on either side is any one segment. */
function samePath(a: string, b: string): boolean {
  const x = a.split('/')
  const y = b.split('/')
  return x.length === y.length && x.every((s, i) => s === y[i] || s.startsWith(':') || y[i]!.startsWith(':'))
}

/** Where a row's `to` finally lands, following further rows: its pathname and the hops taken, or
 *  `loop` when the chain comes back to a row it already took. */
export function follow(rows: readonly Row[], start: Row): { path: string; hops: number } | { loop: string[] } {
  const seen = [start.from]
  let to = start.to
  let hops = 1
  for (;;) {
    const path = concrete(to)
    const next = rows.find((r) => fromPattern(r.from).test(path))
    if (!next) return { path: pathOf(to), hops }
    if (seen.includes(next.from)) return { loop: [...seen, next.from] }
    seen.push(next.from)
    to = next.to
    hops++
  }
}

/** The pathnames lib/routes.ts emits for a page or a handler (not a query state, not a key that is
 *  itself retired). */
const EMITTED = ROUTES.filter((s) => !s.variant && !s.retired).map((s) => s.path)
const lands = (path: string) => EMITTED.some((p) => samePath(p, path))

describe('a retired URL never stops answering (W7, plan §8)', () => {
  it('the golden holds the 99 rows RETIRED had at W7 start', () => {
    expect(GOLDEN.from.length).toBeGreaterThanOrEqual(99)
    expect(new Set(GOLDEN.from).size, 'no row twice').toBe(GOLDEN.from.length)
  })

  it('every golden `from` is still a RETIRED row (a deleted row is a link that breaks)', () => {
    const now = new Set(RETIRED.map((r) => r.from))
    expect(GOLDEN.from.filter((f) => !now.has(f))).toEqual([])
  })

  it('a new RETIRED row is appended to retired.golden.json in the same change', () => {
    const golden = new Set(GOLDEN.from)
    expect(
      RETIRED.filter((r) => !golden.has(r.from)).map((r) => r.from),
      'append these to tests/perimeter/retired.golden.json',
    ).toEqual([])
  })

  it('every row lands on a path lib/routes.ts emits, in at most two hops, with no loop', () => {
    const bad: string[] = []
    for (const row of RETIRED) {
      const end = follow(RETIRED, row)
      if ('loop' in end) bad.push(`${row.from}: a loop, ${end.loop.join(' → ')}`)
      else if (end.hops > MAX_HOPS) bad.push(`${row.from}: ${end.hops} hops`)
      else if (!lands(end.path)) bad.push(`${row.from} → ${row.to}: ${end.path} is not a path lib/routes.ts emits`)
    }
    expect(bad).toEqual([])
  })

  it('the checks bite (negative controls)', () => {
    const loop: Row[] = [{ from: '/a', to: '/b' }, { from: '/b', to: '/a' }]
    expect('loop' in follow(loop, loop[0]!)).toBe(true)
    const long: Row[] = [{ from: '/a', to: '/b' }, { from: '/b', to: '/c' }, { from: '/c', to: '/register' }]
    expect(follow(long, long[0]!)).toEqual({ path: '/register', hops: 3 })
    expect(fromPattern('/desk/deals/:id([0-9a-f-]{36})').test('/desk/deals/00000000-0000-4000-8000-000000000001')).toBe(true)
    expect(fromPattern('/desk/deals/:id([0-9a-f-]{36})').test('/desk/deals/new')).toBe(false)
    expect(fromPattern('/register/alerts/digest/:week(\\d{4}-\\d{2}-\\d{2})').test('/register/alerts/digest/2026-08-31')).toBe(true)
    expect(lands('/no/such/page')).toBe(false)
    expect(lands('/register/commitments/:id')).toBe(true)
  })
})
