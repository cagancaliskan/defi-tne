/* components/charts/technical/observation.ts mirrors the headline's observation builder
   (lib/index/observations.ts `pointObservation`, `countObservation`, `seriesUnit`,
   `decimalsFor`) because that module reaches `node:crypto` and the workspace runs in the
   browser (tests/perimeter/charts-client-graph.test.ts). This pins the mirror to the original,
   field for field, over every kind of day — so a published value in the Technical legend, data
   window and tables is exactly the figure the page headline prints, and the two cannot drift. */
import { describe, expect, it } from 'vitest'
import { columnDecimals, dayObservation, daysObservation, kindKey, seriesUnit } from '@/components/charts/technical/observation'
import { countObservation, decimalsFor, pointObservation, seriesUnit as headlineUnit } from '@/lib/index/observations'
import { UNITS } from '@/lib/fmt/fmt-v0'
import type { FixingPoint } from '@/lib/charts/types'

const day = (over: Partial<FixingPoint> = {}): FixingPoint => ({
  t: '2026-09-22',
  v: '118.40',
  n: 9,
  cp: 4,
  pairs: 5,
  flagged: false,
  publishedAt: '2026-09-22T16:00:00.000Z',
  revisedAt: null,
  mv: 'ref-v0.2',
  ...over,
})

/** The headline's observation of a day, exactly as the page builds it (the chart passes the
 *  column's precision, which the headline takes from the unit). */
function headline(p: FixingPoint, unit: string, nLabel: string) {
  const o = pointObservation({ value: p.v, nTx: p.n, nPairs: p.pairs, flagged: p.flagged, publishedAt: p.publishedAt, methodologyVersion: p.mv }, unit, nLabel, p.publishedAt)
  return { ...o, decimals: decimalsFor(headlineUnit(unit)) }
}

const CASES: [string, FixingPoint, string][] = [
  ['an index day', day(), '$/PTU-mo'],
  ['an assessment day', day({ flagged: true }), '$/PTU-mo'],
  ['a day with n = 0 (no published price)', day({ n: 0, pairs: 0 }), '$/PTU-mo'],
  ['pairs above n (clamped to n)', day({ n: 2, pairs: 7 }), '$/M dTok'],
  ['a per-unit series', day({ v: '0.0123' }), 'per_unit'],
  ['an unknown unit (shown per unit, never guessed)', day(), 'PTU-fortnight'],
  ['a revised day', day({ revisedAt: '2026-09-23T09:00:00.000Z' }), '$/GPU-hr'],
]

describe('technical/observation mirrors the headline builder', () => {
  it.each(CASES)('%s', (_, p, unit) => {
    const mine = dayObservation(p, unit, columnDecimals(seriesUnit(unit)), '{n} transactions')
    expect(mine).toEqual(headline(p, unit, '{n} transactions'))
    // Present-but-undefined keys are the same as absent to toEqual; the keys that exist must match too.
    expect(Object.keys(mine).filter((k) => mine[k as keyof typeof mine] !== undefined).sort()).toEqual(
      Object.entries(headline(p, unit, '{n} transactions'))
        .filter(([, v]) => v !== undefined)
        .map(([k]) => k)
        .sort(),
    )
  })

  it('the unit and the column precision agree for every fmt-v0 unit and an unknown one', () => {
    for (const u of [...UNITS, 'PTU-fortnight']) {
      expect(seriesUnit(u)).toBe(headlineUnit(u))
      expect(columnDecimals(seriesUnit(u))).toBe(decimalsFor(headlineUnit(u)))
    }
  })

  it('a count of days is the headline family\'s count observation', () => {
    expect(daysObservation(67, '2026-09-22T16:00:00.000Z')).toEqual(countObservation(67, '2026-09-22T16:00:00.000Z'))
  })

  it('amber is for index days only: the kind word and the source kind agree', () => {
    expect(dayObservation(day(), '$/PTU-mo', 2, 'n').sourceKind).toBe('transacted')
    expect(dayObservation(day({ flagged: true }), '$/PTU-mo', 2, 'n').sourceKind).toBe('assessment')
    expect(kindKey(day())).toBe('legend.index')
    expect(kindKey(day({ flagged: true }))).toBe('legend.assessment')
  })
})
