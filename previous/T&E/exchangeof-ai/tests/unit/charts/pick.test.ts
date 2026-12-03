/* lib/charts/pick.ts and lib/charts/catalogue.ts — the contract half of spec §2.7-1 and §2.1.

   A reader hands `pickExact` an over-wide row (a percentile, a seller id, the attribution blob) and
   gets back exactly the payload type's keys. Lane A's payload-keys test runs the same check through
   each real reader with a stubbed transaction; this one pins the helper itself and the one
   predicate (a row with no value or no transactions is not a point). */
import { describe, expect, it } from 'vitest'
import { METHOD_ANCHORS } from '@/lib/report/method-anchors'
import { CATALOGUE, SERIES } from '@/lib/charts/catalogue'
import { countPointOf, fixingPointOf, isObservation, pickExact, staffPointOf, stepPointOf } from '@/lib/charts/pick'
import { COUNT_POINT_KEYS, FIXING_POINT_KEYS, SERIES_IDS, STAFF_POINT_KEYS, STEP_POINT_KEYS } from '@/lib/charts/types'

/** What a careless `select *` over the published view would hand a reader. */
const WIDE = {
  t: '2026-09-22',
  v: '118.400000',
  n: 14,
  cp: 9,
  pairs: 11,
  flagged: false,
  publishedAt: '2026-09-22T16:00:00.000Z',
  revisedAt: null,
  mv: 'ref-v0.1',
  createdAt: '2026-09-22T15:00:00.000Z',
  lo: '110.000000',
  hi: '125.000000',
  value_p10: '110.000000',
  value_p90: '125.000000',
  seller_tenant_id: '8c7d…',
  attribution: { pricing: '1.2' },
  basis_composition: { venue_print: '0.8' },
  max_pair_share: '0.31',
  tenant_id: 'x',
}

describe('pickExact', () => {
  it('copies exactly the allowlisted keys and drops everything else', () => {
    expect(Object.keys(pickExact(WIDE, FIXING_POINT_KEYS))).toEqual([...FIXING_POINT_KEYS])
    expect(Object.keys(pickExact(WIDE, STAFF_POINT_KEYS))).toEqual([...STAFF_POINT_KEYS])
  })

  it('refuses a row that lacks a key: a reader that forgot a column is a bug, not a null', () => {
    const { mv: _mv, ...short } = WIDE
    void _mv
    expect(() => pickExact(short, FIXING_POINT_KEYS)).toThrow(/mv/)
    expect(() => pickExact({ ...WIDE, cp: undefined }, FIXING_POINT_KEYS)).toThrow(/cp/)
  })
})

describe('the point builders', () => {
  it('a fixing point carries exactly FixingPoint\'s keys, never lo, hi or createdAt', () => {
    const p = fixingPointOf(WIDE)!
    expect(Object.keys(p)).toEqual(['t', 'v', 'n', 'cp', 'pairs', 'flagged', 'publishedAt', 'revisedAt', 'mv'])
    expect(p).not.toHaveProperty('lo')
    expect(JSON.stringify(p)).not.toMatch(/p10|p90|seller|attribution|basis_composition|max_pair_share|tenant_id|"lo"|"hi"/)
  })

  it('the one predicate: no value or no transaction is not a published point', () => {
    expect(fixingPointOf({ ...WIDE, v: null })).toBeNull()
    expect(fixingPointOf({ ...WIDE, n: 0 })).toBeNull()
    expect(isObservation({ v: '1', n: 1 })).toBe(true)
    expect(isObservation({ v: '1', n: 0 })).toBe(false)
    expect(fixingPointOf({ ...WIDE, n: null })).toBeNull()
  })

  it('a count that is not a number throws before the predicate, never drops the row in silence', () => {
    // `count(*)` aliased as `n` arrives from the driver as a BigInt; a numeric cast as a string.
    for (const n of [BigInt(14), '14', 14.5, -1]) expect(() => fixingPointOf({ ...WIDE, n }), String(n)).toThrow(/n is malformed/)
    // …even on a row the predicate would drop anyway.
    expect(() => fixingPointOf({ ...WIDE, v: null, n: BigInt(0) })).toThrow(/n is malformed/)
  })

  it('a malformed value throws instead of reaching a chart', () => {
    for (const bad of [{ v: '1,5' }, { v: 118.4 }, { t: '22 Sep 2026' }, { publishedAt: '2026-09-22 16:00' }, { n: 1.5 }, { flagged: 'no' }, { mv: '' }]) {
      expect(() => fixingPointOf({ ...WIDE, ...bad }), JSON.stringify(bad)).toThrow()
    }
  })

  it('a staff point keeps lo, hi and a draft\'s null publishedAt', () => {
    const s = staffPointOf({ ...WIDE, publishedAt: null })!
    expect(Object.keys(s)).toEqual([...STAFF_POINT_KEYS])
    expect([s.publishedAt, s.lo, s.hi]).toEqual([null, '110.000000', '125.000000'])
  })

  it('count and step points', () => {
    expect(Object.keys(countPointOf({ t: '2026-09-21', c: 4, open: true, provider: 'openai' }))).toEqual([...COUNT_POINT_KEYS])
    expect(() => countPointOf({ t: '2026-09-21', c: -1, open: true })).toThrow()
    const step = stepPointOf({ from: '2026-01-01', to: null, v: '120', kind: 'posted', basis: 'list', at: '2026-01-01T00:00:00Z', tenant_id: 'x' })
    expect(Object.keys(step)).toEqual([...STEP_POINT_KEYS])
    expect(() => stepPointOf({ ...step, kind: 'quote' })).toThrow()
  })
})

describe('the catalogue (spec §2.1)', () => {
  it('has the five v1 series, in id order', () => {
    expect(CATALOGUE.map((c) => c.id)).toEqual([...SERIES_IDS])
  })

  it('names only audiences the §2.4 truth table can hand out for each series', () => {
    expect(SERIES['index.fixing'].audiences).toEqual(['licensee', 'customer', 'index', 'regulator'])
    expect(SERIES['index.point.staff'].audiences).toEqual(['index', 'regulator'])
    expect(SERIES['index.sample.staff'].audiences).toEqual(['index', 'regulator'])
    expect(SERIES['market.activity.count'].audiences).toEqual(['market'])
    expect(SERIES['ref.list_rate'].audiences).toEqual(['tenant'])
  })

  it('points every series at a method anchor /method renders; a primary needs 6 published days', () => {
    for (const c of CATALOGUE) expect(METHOD_ANCHORS as readonly string[], c.id).toContain(c.method.slice(1))
    expect(SERIES['index.fixing'].min).toBe(6)
    expect(SERIES['index.fixing'].forms).not.toContain('area')
  })
})
