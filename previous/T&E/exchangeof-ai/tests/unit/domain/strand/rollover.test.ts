import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { applyRollover, isStrandRefusal, strandV0 } from '@/domain/strand'
import { loadForecastFixture } from './fixtures'

function forecast() {
  const { daily } = loadForecastFixture('flat')
  const r = strandV0(daily, new Decimal(200000), 180)
  if (isStrandRefusal(r)) throw new Error('unexpected refusal')
  return r
}

describe('applyRollover (05 §2.5 step 4)', () => {
  it("'forfeit' — the default: headline unchanged, no deferred value, no ambiguity", () => {
    const r = forecast()
    const out = applyRollover(r, 'forfeit')
    expect(out.headline).toBe(r)
    expect(out.deferredValue).toBeUndefined()
    expect(out.optimisticBound).toBeUndefined()
    expect(out.ambiguityFlag).toBe(false)
  })

  it("'rollover' — stranded is zero by definition, deferred value reports what would have stranded", () => {
    const r = forecast()
    const out = applyRollover(r, 'rollover')
    if (isStrandRefusal(out.headline)) throw new Error('unexpected refusal shape')
    expect(out.headline.expectedStranded.toString()).toBe('0')
    expect(out.headline.strandedP10.toString()).toBe('0')
    expect(out.headline.strandedP90.toString()).toBe('0')
    expect(out.deferredValue?.toString()).toBe('20000')
    expect(out.optimisticBound).toBeUndefined()
    expect(out.ambiguityFlag).toBe(false)
  })

  it("'unknown' — forfeit case is the headline, rollover case is the optimistic bound, flagged", () => {
    const r = forecast()
    const out = applyRollover(r, 'unknown')
    expect(out.headline).toBe(r) // forfeit headline, unchanged
    if (isStrandRefusal(out.optimisticBound!)) throw new Error('unexpected refusal shape')
    expect(out.optimisticBound?.expectedStranded.toString()).toBe('0')
    expect(out.deferredValue?.toString()).toBe('20000')
    expect(out.ambiguityFlag).toBe(true)
  })

  it("'partial_rollover' — no corpus formula and no fraction input; treated as the ambiguous branch", () => {
    const r = forecast()
    const out = applyRollover(r, 'partial_rollover')
    expect(out.ambiguityFlag).toBe(true)
    expect(out.optimisticBound).toBeDefined()
  })

  it('a refusal (insufficient history) passes through unchanged, no ambiguity', () => {
    const { daily } = loadForecastFixture('flat')
    const refusal = strandV0(daily.slice(-10), new Decimal(1000), 30)
    const out = applyRollover(refusal, 'unknown')
    expect(out.headline).toBe(refusal)
    expect(out.ambiguityFlag).toBe(false)
  })
})
