import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { DEFAULT_STRAND_PARAMS, STRAND_MODEL_VERSION, Z90, centralPath, isStrandRefusal, strandV0 } from '@/domain/strand'
import { loadForecastFixture } from './fixtures'

describe('strand-v0 — Z90 and L (16 §6.2)', () => {
  it('Z90 is the exact constant the corpus prints', () => {
    expect(Z90.toString()).toBe('1.2815515681605769')
  })
  it('the default L is 5.0, and the result always prints the L it used', () => {
    expect(DEFAULT_STRAND_PARAMS.L.toString()).toBe('5')
    const { daily } = loadForecastFixture('flat')
    const r = strandV0(daily, new Decimal(1000), 30)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.L.toString()).toBe('5')
    expect(r.modelVersion).toBe(STRAND_MODEL_VERSION)
  })
})

describe('strand-v0 — <28 days refuses with run rates only', () => {
  it('refuses below 28 days and prints only observed/required run rate, no dollar figure', () => {
    const { daily } = loadForecastFixture('flat')
    const r = strandV0(daily.slice(-20), new Decimal(100000), 180)
    expect(isStrandRefusal(r)).toBe(true)
    if (!isStrandRefusal(r)) throw new Error('expected refusal')
    expect(r.quality).toBe('insufficient_history')
    expect(r.observedRunRate.toString()).toBe('1000')
    expect(r.requiredRunRate.toString()).toBe('555.5555555555555555555555555555555555556')
    // no dollar-shaped stranding field exists on the refusal shape at all
    expect('expectedStranded' in r).toBe(false)
  })
  it('exactly 28 days does not refuse', () => {
    const { daily } = loadForecastFixture('flat')
    const r = strandV0(daily.slice(-28), new Decimal(1000), 30)
    expect(isStrandRefusal(r)).toBe(false)
  })
})

describe('strand-v0 — quality thresholds (dollar-alert suppression signal)', () => {
  it('< 90 days of history is quality=low; >= 90 is quality=medium', () => {
    const { daily } = loadForecastFixture('flat')
    const low = strandV0(daily.slice(-89), new Decimal(1000), 30)
    const medium = strandV0(daily.slice(-90), new Decimal(1000), 30)
    if (isStrandRefusal(low) || isStrandRefusal(medium)) throw new Error('unexpected refusal')
    expect(low.quality).toBe('low')
    expect(medium.quality).toBe('medium')
    // This is the signal domain/alerts reads to suppress the dollar-figure alert: a
    // 'low'-quality result still carries expectedStranded, but consumers must gate on
    // quality before surfacing it as a customer-facing dollar figure (05 §2.5 cold-start
    // rule; 16 §6.2 weakness 6). The field is present either way — strand-v0 itself never
    // hides the number, it only labels its confidence.
    expect(low).toHaveProperty('expectedStranded')
    expect(medium).toHaveProperty('expectedStranded')
  })
})

describe('strand-v0 — flat/growing/decaying commitments produce pinned p10/p50/p90 (numbers committed)', () => {
  it('flat: constant $1000/day, H=180, remaining=200000 (consumption exceeds remaining)', () => {
    const { daily } = loadForecastFixture('flat')
    const r = strandV0(daily, new Decimal(200000), 180)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('180000')
    expect(r.sd.toString()).toBe('0')
    expect(r.expectedStranded.toString()).toBe('20000')
    expect(r.strandedP10.toString()).toBe('20000')
    expect(r.strandedP90.toString()).toBe('20000')
    expect(r.pStrand).toBe(1)
    expect(r.requiredRunRate.toString()).toBe('1111.111111111111111111111111111111111111')
    expect(r.observedRunRate.toString()).toBe('1000')
    expect(r.quality).toBe('medium')
  })

  it('flat: same series, remaining below the central path (fully consumed and then some)', () => {
    const { daily } = loadForecastFixture('flat')
    const r = strandV0(daily, new Decimal(150000), 180)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('180000')
    expect(r.expectedStranded.toString()).toBe('0')
    expect(r.strandedP10.toString()).toBe('0')
    expect(r.strandedP90.toString()).toBe('0')
    expect(r.pStrand).toBe(0)
  })

  it('growing: +1%/day compounding, H=180, remaining=1160000', () => {
    const { daily } = loadForecastFixture('growing')
    const r = strandV0(daily, new Decimal(1160000), 180)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('1145518.413436313512482236654441767883646')
    expect(r.sd.toString()).toBe('9780.860907027024102818894775166745487312')
    expect(r.expectedStranded.toString()).toBe('14481.586563686487517763345558232116354')
    expect(r.strandedP10.toString()).toBe('1946.908930325522236640409992434226829')
    expect(r.strandedP90.toString()).toBe('27016.264197047452798886281124030005879')
    expect(r.pStrand).toBeCloseTo(0.9306439655986852, 12)
    // p10 < p50 (expected) < p90, and the central path itself grows super-linearly —
    // the shape 16 §6.2 weakness 1 warns overstates stranding is absent here: a genuinely
    // fast-growing account shows LOW stranding, as this fixture demonstrates.
    expect(r.strandedP10.lessThan(r.expectedStranded)).toBe(true)
    expect(r.expectedStranded.lessThan(r.strandedP90)).toBe(true)
  })

  it('decaying: -1%/day compounding, H=180, remaining=45000', () => {
    const { daily } = loadForecastFixture('decaying')
    const r = strandV0(daily, new Decimal(45000), 180)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('40679.66154041108975448051872226510384306')
    expect(r.sd.toString()).toBe('2773.723356501280828756646118225042628252')
    expect(r.expectedStranded.toString()).toBe('4320.33845958891024551948127773489615694')
    expect(r.strandedP10.toString()).toBe('765.66894242107490737349143299130631178')
    expect(r.strandedP90.toString()).toBe('7875.0079767567455836654711224784860021')
    expect(r.pStrand).toBeCloseTo(0.9403353804684699, 12)
  })
})

describe('strand-v0 — step changes applied deterministically (16 §6.2 weakness 5)', () => {
  it('a +40% step from day 30 of a 180-day horizon adds exactly 150 days at the stepped rate', () => {
    const { daily, steps } = loadForecastFixture('step-change')
    const cumNoStep = centralPath(daily, 180, [])
    const cumWithStep = centralPath(daily, 180, steps)
    expect(cumNoStep.toString()).toBe('180000')
    expect(cumWithStep.toString()).toBe('240000')
    expect(cumWithStep.minus(cumNoStep).toString()).toBe('60000') // 400 extra/day * 150 days
  })

  it('feeds through strandV0 end to end', () => {
    const { daily, steps } = loadForecastFixture('step-change')
    const r = strandV0(daily, new Decimal(260000), 180, steps)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('240000')
    expect(r.expectedStranded.toString()).toBe('20000')
  })
})

describe('strand-v0 — g28 clamp ∈ [0.5, 2.0]', () => {
  it('extreme growth (20%/day) is clamped, not left to run away', () => {
    const daily = Array.from({ length: 120 }, (_, i) => new Decimal(100).times(new Decimal('1.2').pow(i)))
    const r = strandV0(daily, new Decimal(1000000), 60)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    // Unclamped, 20%/day compounding over 60 days would run into the sextillions; clamped
    // at g28<=2.0 the 60-day central path still lands under $10T, several orders of
    // magnitude smaller than the unclamped path would be.
    expect(r.cum.lessThan(new Decimal('10000000000000'))).toBe(true)
    expect(r.cum.toString()).toBe('7681185147739.675891248679030835968345121')
  })
  it('extreme decline (-20%/day) is clamped at the floor, not left to collapse to zero', () => {
    const daily = Array.from({ length: 120 }, (_, i) => new Decimal(100000).times(new Decimal('0.8').pow(i)))
    const r = strandV0(daily, new Decimal(10000), 60)
    if (isStrandRefusal(r)) throw new Error('unexpected refusal')
    expect(r.cum.toString()).toBe('0.0006846144103242211298656123497020437539343')
    expect(r.expectedStranded.toString()).toBe('9999.999315385589675778870134387650297956')
  })
})

describe('strand-v0 — determinism', () => {
  it('the same input produces byte-identical output on repeated calls', () => {
    const { daily, steps } = loadForecastFixture('growing')
    const a = strandV0(daily, new Decimal(1160000), 180, steps)
    const b = strandV0(daily, new Decimal(1160000), 180, steps)
    expect(JSON.stringify(a, (_, v) => (v instanceof Decimal ? v.toString() : v))).toBe(
      JSON.stringify(b, (_, v) => (v instanceof Decimal ? v.toString() : v)),
    )
  })
})
