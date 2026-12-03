/* domain/desk/friday — fillRatePct (Wave 0 T1, 24 Sep 2026).

   The Friday sheet printed a fill rate of 157.1%: every listing (matched or not) over the
   listings currently `listed`. The rate is now matched ÷ ever listed, a subset over its own
   superset, so it lives in [0, 100] — and an input that cannot be a subset and its superset
   is an em dash, never a clamped 100%. */
import { describe, expect, it } from 'vitest'

import { fillRatePct } from '@/domain/desk/friday'

describe('fillRatePct(everListed, matched)', () => {
  it('is matched ÷ ever listed, as a percentage', () => {
    expect(fillRatePct(23, 18)?.toFixed(2)).toBe('78.26')
    expect(fillRatePct(4, 1)?.toFixed(2)).toBe('25.00')
    expect(fillRatePct(3, 3)?.toFixed(2)).toBe('100.00')
    expect(fillRatePct(7, 0)?.toFixed(2)).toBe('0.00')
  })

  it('is null when nothing was ever listed — there is no rate, not a zero one', () => {
    expect(fillRatePct(0, 0)).toBeNull()
  })

  it('is null, not 100, when the counts cannot be a subset and its superset', () => {
    // The shape of the old bug: 33 listings over 21 currently listed.
    expect(fillRatePct(21, 33)).toBeNull()
    expect(fillRatePct(-1, 0)).toBeNull()
    expect(fillRatePct(5, -1)).toBeNull()
    expect(fillRatePct(5.5, 1)).toBeNull()
    expect(fillRatePct(5, 1.5)).toBeNull()
    expect(fillRatePct(Number.NaN, 1)).toBeNull()
  })

  it('never leaves 0–100 for any valid pair', () => {
    for (let listed = 1; listed <= 40; listed++) {
      for (let matched = 0; matched <= listed; matched++) {
        const r = fillRatePct(listed, matched)
        expect(r, `${matched}/${listed}`).not.toBeNull()
        expect(r!.gte(0) && r!.lte(100), `${matched}/${listed} → ${r!.toString()}`).toBe(true)
      }
    }
  })
})
