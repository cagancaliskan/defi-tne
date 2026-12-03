/* lib/fmt/direction.ts — the arrow never contradicts the printed number (ADR-0008, 22 Sep 2026).

   The cases the plan names (§3.2), the half-way cases in fmt-v0's own rounding mode
   (ROUND_HALF_EVEN, domain/decimal.ts), and an agreement sweep against `num()` itself: for
   every value, `directionOf` is neutral exactly when `num()` prints a zero, and decrease
   exactly when it prints U+2212. The sweep is the claim; the named cases are how a reader
   checks it by eye. */
import { describe, expect, it } from 'vitest'

import { Decimal } from '@/domain/decimal'
import { DIRECTION_ATTR, directionOf } from '@/lib/fmt/direction'
import { num } from '@/lib/fmt/fmt-v0'

const d = (s: string) => new Decimal(s)

describe('directionOf', () => {
  it('rounds at the printed precision, then takes the sign', () => {
    expect(directionOf(d('-0.001'), 2)).toBe('neutral')
    expect(directionOf(d('0.006'), 2)).toBe('increase')
    expect(directionOf(d('-1'), 0)).toBe('decrease')
    expect(directionOf(d('0'), 2)).toBe('neutral')
    expect(directionOf(d('-0'), 2)).toBe('neutral')
    expect(directionOf(d('-0.4'), 0)).toBe('neutral')
    expect(directionOf(d('1250000'), 0)).toBe('increase')
  })

  it('breaks a tie the way fmt-v0 does — half to even', () => {
    // 0.005 → 0.00 and −0.005 → −0.00: the even neighbour is zero, so there is no movement to show
    expect(directionOf(d('0.005'), 2)).toBe('neutral')
    expect(directionOf(d('-0.005'), 2)).toBe('neutral')
    // 0.015 → 0.02: the even neighbour is away from zero
    expect(directionOf(d('0.015'), 2)).toBe('increase')
    expect(directionOf(d('-0.015'), 2)).toBe('decrease')
    // 0.5 → 0 and 1.5 → 2 at whole units
    expect(directionOf(d('0.5'), 0)).toBe('neutral')
    expect(directionOf(d('-1.5'), 0)).toBe('decrease')
    expect(num('0.005', 2)).toBe('0.00')
    expect(num('0.5', 0)).toBe('0')
  })

  it('agrees with the sign num() prints, for every value in the sweep', () => {
    const values = ['0', '-0', '0.001', '-0.001', '0.004', '0.005', '-0.005', '0.0051', '-0.0051', '0.006', '0.015', '-0.025', '0.49', '0.5', '-0.5', '0.51', '1.5', '-2.5', '12345.675', '-12345.665']
    for (const v of values) {
      for (const decimals of [0, 1, 2, 3]) {
        const printed = num(v, decimals)
        const dir = directionOf(d(v), decimals)
        const printedZero = /^−?[0,.]+$/.test(printed)
        const printedNegative = printed.startsWith('−')
        const expected = printedZero ? 'neutral' : printedNegative ? 'decrease' : 'increase'
        expect(dir, `${v} at ${decimals} printed ${printed}`).toBe(expected)
      }
    }
  })

  it('refuses a value it cannot print', () => {
    expect(() => directionOf(d('Infinity'), 2)).toThrow(TypeError)
    expect(() => directionOf(d('-Infinity'), 2)).toThrow(TypeError)
    expect(() => directionOf(d('NaN'), 2)).toThrow(TypeError)
  })

  it('refuses a precision num() would refuse', () => {
    expect(() => directionOf(d('1'), -1)).toThrow(RangeError)
    expect(() => directionOf(d('1'), 1.5)).toThrow(RangeError)
    expect(() => num('1', -1)).toThrow(RangeError)
  })
})

describe('DIRECTION_ATTR', () => {
  it('maps each direction to the data-direction vocabulary', () => {
    expect(DIRECTION_ATTR).toEqual({ increase: 'up', decrease: 'down', neutral: 'flat' })
  })
})
