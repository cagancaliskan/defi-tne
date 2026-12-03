/* Row → figure (lib/queries/register/observations.ts): Invariant 17's five things on every
   figure, the em dash instead of a zero, a suppressed figure carrying its reason, and a
   forecast never labelled "measured". */
import { describe, expect, it } from 'vitest'

import { completenessOf, notMeasured, observation, qualityOfColumn, qualityOfForecast, suppress } from '@/lib/queries/register/observations'

describe('observations', () => {
  it('a forecast is derived or estimated, never measured (16 §6.2)', () => {
    expect(qualityOfForecast('high')).toBe('derived')
    expect(qualityOfForecast('medium')).toBe('derived')
    expect(qualityOfForecast('low')).toBe('estimated')
    expect(qualityOfForecast('insufficient_history')).toBe('unmeasurable')
    for (const q of ['high', 'medium', 'low', 'insufficient_history', 'nonsense']) expect(qualityOfForecast(q)).not.toBe('measured')
  })

  it('an unknown data-quality column is estimated, not measured', () => {
    expect(qualityOfColumn('measured')).toBe('measured')
    expect(qualityOfColumn(null)).toBe('estimated')
    expect(qualityOfColumn('verified')).toBe('estimated')
  })

  it('completeness is parsed without floats, clamped to 0–1', () => {
    expect(completenessOf('97.25')).toBe(0.9725)
    expect(completenessOf('100')).toBe(1)
    expect(completenessOf('120')).toBe(1)
    expect(completenessOf(null)).toBeUndefined()
    expect(completenessOf('n/a')).toBeUndefined()
  })

  it('nothing measured renders as an unmeasurable null, never a zero', () => {
    const o = notMeasured('USD', 2, '2026-09-14T09:00:00.000Z', '#strand-v0')
    expect(o.value).toBeNull()
    expect(o.quality).toBe('unmeasurable')
    expect(o.observedAt).toMatch(/Z$/)
  })

  it('a suppressed figure keeps its value out of the headline and its reason beside it (Invariant 18)', () => {
    const o = observation({ value: '1250000.00', unit: 'USD', decimals: 2, observedAt: '2026-09-14T09:00:00.000Z', quality: 'derived', sourceKind: 'derived', method: '#spread-v0' })
    const s = suppress(o, 'posted_modelled_share_over_0.80', 'posted 0.86 · modelled 0.02')
    expect(s.suppressed).toEqual({ reason: 'posted_modelled_share_over_0.80', show: 'posted 0.86 · modelled 0.02' })
    expect(o.suppressed).toBeUndefined()
  })
})
