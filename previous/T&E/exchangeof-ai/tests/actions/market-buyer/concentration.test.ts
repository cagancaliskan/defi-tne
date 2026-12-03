/* The quarter-concentration rule, said before the press (walk loop 3, Round 3): ONE copy of the
   arithmetic (domain/concentration `buyerConcentration`) that the match refuses on and the Buy
   sheet asks first; the smallest slice the sheet asks it for (`smallestLift`); the day the share is
   counted afresh (`nextQuarterStart`). Pure; no database. And the source shape that keeps it one
   copy: the match calls the shared read and the pure function, and holds no maths of its own. */
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

import { BUYER_CAP_MIN_SLICES, buyerConcentration, nextQuarterStart } from '@/domain/concentration'

// The pure helper needs no database; the module's SQL door is stubbed so importing it opens none.
vi.mock('@/lib/queries/market-buyer/sql', () => ({ one: async () => null, rows: async () => [], raw: () => ({}), toIso: () => null, asMarketReader: async () => null }))
const { smallestLift } = await import('@/lib/queries/market-buyer/eligibility')

/** A quarter past its minimum volume: four slices already, so this one is the fifth. */
const busy = (quarterUnits: string, buyerUnits: string) => ({ quarterUnits, buyerUnits, slices: BUYER_CAP_MIN_SLICES - 1 })

describe('buyerConcentration — the 20% per-instrument-per-quarter rule (08 §2.1)', () => {
  it('exactly 20% with this slice is not above the cap: the buy goes through', () => {
    // (10 + 10) / (90 + 10) = 0.20
    const r = buyerConcentration('azure_ptu', busy('90', '10'), '10')
    expect(r.share.ratio.toString()).toBe('0.2')
    expect(r.share.exceeds).toBe(false)
    expect(r.refuses).toBe(false)
  })
  it('a hair above 20% is refused', () => {
    const r = buyerConcentration('azure_ptu', busy('90', '10'), '10.000001')
    expect(r.share.exceeds).toBe(true)
    expect(r.refuses).toBe(true)
  })
  it('already at 20%, even the finest slice crosses it', () => {
    expect(buyerConcentration('azure_ptu', busy('100', '20'), '0.000001').refuses).toBe(true)
    expect(buyerConcentration('azure_ptu', busy('100', '20'), '0').refuses, 'nothing bought is no share added').toBe(false)
  })
  it('below the minimum volume the cap is not applied, however large the share', () => {
    const early = { quarterUnits: '0', buyerUnits: '0', slices: BUYER_CAP_MIN_SLICES - 2 }
    expect(buyerConcentration('azure_ptu', early, '500').share.exceeds).toBe(true)
    expect(buyerConcentration('azure_ptu', early, '500').refuses).toBe(false)
  })
  it('the cap is the share of the instrument quarter, every buyer counted', () => {
    expect(buyerConcentration('azure_ptu', busy('1000', '0'), '50').refuses).toBe(false)
    expect(buyerConcentration('azure_ptu', busy('1000', '150'), '100').refuses).toBe(true)
  })
})

describe('nextQuarterStart — when the buyer can buy again', () => {
  it('the first day of the next calendar quarter', () => {
    expect(nextQuarterStart('2026-10-10')).toBe('2027-01-01')
    expect(nextQuarterStart('2026-01-01')).toBe('2026-04-01')
    expect(nextQuarterStart('2026-03-31')).toBe('2026-04-01')
    expect(nextQuarterStart('2026-06-15')).toBe('2026-07-01')
    expect(nextQuarterStart('2026-09-30')).toBe('2026-10-01')
    expect(nextQuarterStart('2026-12-31')).toBe('2027-01-01')
  })
})

describe('smallestLift — the slice the sheet asks the rule for', () => {
  it('an indivisible offer is bought whole', () => {
    expect(smallestLift({ divisible: false, unitsAvailable: '50', minLot: '5' })).toBe('50')
  })
  it('a divisible offer down to its minimum lot', () => {
    expect(smallestLift({ divisible: true, unitsAvailable: '50', minLot: '5' })).toBe('5')
  })
  it('less than a lot left: the remainder (SEC-067)', () => {
    expect(smallestLift({ divisible: true, unitsAvailable: '3', minLot: '5' })).toBe('3')
  })
  it('no minimum lot: the finest units the door reads', () => {
    expect(smallestLift({ divisible: true, unitsAvailable: '50', minLot: null })).toBe('0.000001')
  })
})

describe('one copy of the rule (source shape)', () => {
  const match = readFileSync('lib/actions/transfers/core/match.ts', 'utf8')
  it('the match reads the quarter through the shared read and refuses on the pure function', () => {
    expect(match).toMatch(/await buyerQuarterOf\(tx, \{ ruleKey: l\.rule_key, tenantId: input\.buyerTenantId, today \}\)/)
    expect(match).toMatch(/buyerConcentration\(l\.instrument, quarter, units\)/)
    expect(match).toMatch(/throw new TransferRefusal\('buyer_concentration'/)
  })
  it('the match holds no second copy of the read or the arithmetic', () => {
    expect(match).not.toContain('from market.slice s')
    expect(match).not.toMatch(/buyerShare\(/)
    expect(match).not.toMatch(/sliceCount/)
  })
  it('the sheet asks the same pure function through the same read', () => {
    const elig = readFileSync('lib/queries/market-buyer/eligibility.ts', 'utf8')
    const limits = elig.slice(elig.indexOf('export async function buyLimitsFor'))
    expect(limits).toMatch(/await buyerQuarterOf\(tx, /)
    expect(limits).toMatch(/buyerConcentration\(l\.instrument, quarter, smallestLift\(offer\)\)/)
  })
})
