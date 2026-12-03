/* Charts spec §0.1 S-1 — the seed draws a chart honestly, or not at all.

   Series B carries a history an index chart can be drawn from: at least 30 published days, every
   value computed by the house `assessWindow` from seeded prints (db/seed/index-area.ts
   `assessedDays`, the same function the seed stores from), with assessment days flagged by COUNT
   and by CONCENTRATION — never three in a row, which would have suspended the series — and never a
   day whose print set differs from the day before by exactly one print: with equal weights,
   p = n·V(t) − (n−1)·V(t−1) would give that one print's price to anyone holding both days (F-3a).

   Series A (published since the demo set, round 3 Stage 3) has its own block at the end.

   The database half (the rows the seed actually wrote) is tests/db/index-series-history.test.ts. */
import { describe, expect, it } from 'vitest'

import { assessedDays, seededSeries } from '@/db/seed/index-area'
import { dateFromEpoch } from '@/db/seed/scenario'
import { dec } from '@/domain/decimal'

const B = seededSeries().find((s) => s.key === 'B')!
const DAYS = assessedDays(B)
const included = (d: (typeof DAYS)[number]) => new Set(d.assessment.decisions.filter((x) => x.included).map((x) => x.referenceId))
const candidates = (d: (typeof DAYS)[number]) => new Set(d.window.map((r) => r.id))
const symmetricDifference = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length

describe('S-1 · Series B’s seeded history', () => {
  it('publishes at least 30 days, each a real observation (a value, n > 0)', () => {
    expect(DAYS.length).toBeGreaterThanOrEqual(30)
    for (const d of DAYS) {
      expect(d.assessment.draft.nTx, d.asOf).toBeGreaterThan(0)
      expect(d.assessment.draft.value.gt(0), d.asOf).toBe(true)
    }
  })

  it('has an assessment by count and an assessment by concentration, and never three flagged days in a row', () => {
    const flagged = DAYS.filter((d) => d.assessment.draft.flagged)
    expect(flagged.length).toBeGreaterThanOrEqual(2)
    const reasons = flagged.map((d) => d.assessment.draft.flagReason)
    expect(reasons.some((r) => r.includes('n_tx_below_min'))).toBe(true)
    // A concentration day that is not also short of prints: the threshold it fails is the share.
    expect(reasons.some((r) => !r.includes('n_tx_below_min') && (r.includes('contributor_share_exceeded') || r.includes('pair_share_exceeded')))).toBe(true)
    let run = 0
    for (const d of DAYS) {
      run = d.assessment.draft.flagged ? run + 1 : 0
      expect(run, `${d.asOf} is the third flagged day in a row`).toBeLessThan(3)
    }
  })

  it('never lets exactly one print in or out between two published days — included or candidate', () => {
    for (let i = 1; i < DAYS.length; i++) {
      const [a, b] = [DAYS[i - 1]!, DAYS[i]!]
      expect(symmetricDifference(included(a), included(b)), `${a.asOf} → ${b.asOf} (included)`).not.toBe(1)
      expect(symmetricDifference(candidates(a), candidates(b)), `${a.asOf} → ${b.asOf} (candidates)`).not.toBe(1)
      const entering = [...included(b)].filter((x) => !included(a).has(x)).length
      expect(entering, `${b.asOf}: one new print`).not.toBe(1)
    }
  })

  it('moves: the values vary, in both directions (a chart with ≥ 6 observations that vary)', () => {
    const values = DAYS.map((d) => d.assessment.draft.value)
    expect(new Set(values.map((v) => v.toFixed(10))).size).toBeGreaterThanOrEqual(6)
    let up = false
    let down = false
    for (let i = 1; i < values.length; i++) {
      if (values[i]!.gt(values[i - 1]!)) up = true
      if (values[i]!.lt(values[i - 1]!)) down = true
    }
    expect(up && down).toBe(true)
  })

  it('keeps the last day the index journey reads: seven prints from twelve counterparties, one print held', () => {
    const last = DAYS[DAYS.length - 1]!
    expect(last.day).toBe(-1)
    expect(last.assessment.draft.nTx).toBe(7)
    expect(last.assessment.counterparties).toBe(12)
    expect(last.assessment.draft.flagged).toBe(false)
    expect(last.assessment.decisions.filter((d) => !d.included).map((d) => d.exclusionReason)).toEqual(['held_for_review'])
    // Computed, not typed: the stored value is what the house assessment gives for the window.
    expect(last.assessment.draft.value.toDecimalPlaces(10).eq(dec('0.6253562500'))).toBe(true)
  })

  it('publishes on consecutive calendar days, ascending, ending the day before the epoch', () => {
    for (let i = 1; i < DAYS.length; i++) expect(DAYS[i]!.day - DAYS[i - 1]!.day).toBe(1)
    expect(DAYS[DAYS.length - 1]!.asOf).toBe(dateFromEpoch(-1))
  })
})

/* Series A, published since the demo set (round 3, Stage 3; plan Part 1: "so the demo seller's
   capacity has a chart"). Its prints are dated relative to the epoch, so the same holds on the
   pinned demo clock and on the real date. */
describe('S-1 · Series A’s seeded history (the demo seller’s chart)', () => {
  const A = seededSeries().find((s) => s.key === 'A')!
  const ADAYS = assessedDays(A)
  const inA = (d: (typeof ADAYS)[number]) => new Set(d.assessment.decisions.filter((x) => x.included).map((x) => x.referenceId))
  const candA = (d: (typeof ADAYS)[number]) => new Set(d.window.map((r) => r.id))

  it('is published, at least six consecutive days ending the day before the epoch', () => {
    expect(A.state).toBe('published')
    expect(ADAYS.length).toBeGreaterThanOrEqual(6)
    for (let i = 1; i < ADAYS.length; i++) expect(ADAYS[i]!.day - ADAYS[i - 1]!.day).toBe(1)
    expect(ADAYS[ADAYS.length - 1]!.asOf).toBe(dateFromEpoch(-1))
  })

  it('every published day is an index day: five prints or more, no party or pair over its cap', () => {
    for (const d of ADAYS) {
      expect(d.assessment.draft.nTx, d.asOf).toBeGreaterThanOrEqual(5)
      expect(d.assessment.draft.flagged, `${d.asOf}: ${d.assessment.draft.flagReason.join(',')}`).toBe(false)
    }
  })

  it('never lets exactly one print in or out between two published days (F-3a)', () => {
    for (let i = 1; i < ADAYS.length; i++) {
      const [a, b] = [ADAYS[i - 1]!, ADAYS[i]!]
      expect(symmetricDifference(inA(a), inA(b)), `${a.asOf} → ${b.asOf} (included)`).not.toBe(1)
      expect(symmetricDifference(candA(a), candA(b)), `${a.asOf} → ${b.asOf} (candidates)`).not.toBe(1)
    }
  })

  it('moves, in both directions (a chart that varies)', () => {
    const values = ADAYS.map((d) => d.assessment.draft.value)
    expect(new Set(values.map((v) => v.toFixed(10))).size).toBeGreaterThanOrEqual(2)
    let up = false
    let down = false
    for (let i = 1; i < values.length; i++) {
      if (values[i]!.gt(values[i - 1]!)) up = true
      if (values[i]!.lt(values[i - 1]!)) down = true
    }
    expect(up && down).toBe(true)
  })

  it('every print’s tenor sits in the 6-12 month bucket', () => {
    for (const p of A.prints) {
      expect(p.tenorDays, p.key).toBeGreaterThanOrEqual(181)
      expect(p.tenorDays, p.key).toBeLessThanOrEqual(365)
    }
  })
})
