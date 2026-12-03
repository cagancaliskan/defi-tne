/* 20 §5 exact — the four worked examples A–D, the two limits, the empty corridor.
   docs/design/panel/integrity.md §3.7. */
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { corridor, effectiveAllIn, netRecovery, useValueFromForecast, type CorridorInput } from '@/domain/corridor'

const base = (over: Partial<CorridorInput>): CorridorInput => ({
  structure: 'prepaid',
  listRate: '10',
  committed: '8',
  exitCost: null,
  useValue: '0',
  sellerFeeRate: '0.10',
  buyerFeeRate: '0',
  waiver: false,
  ...over,
})

describe('domain/corridor — worked examples A–D (20 §5)', () => {
  it('A — prepaid 10/8: ceiling 10.00, floor 0.80, open', () => {
    const r = corridor(base({ structure: 'prepaid', listRate: '10', committed: '8' }))
    expect(r.ceiling.toFixed(2)).toBe('10.00')
    expect(r.floor.toFixed(2)).toBe('0.80')
    expect(r.status).toBe('open')
    expect(r.gap).toBeNull()
  })

  it('B — take-or-pay, below list, no exit: 10/8/exit 8 → ceiling 2.00, floor -7.20, open', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '10', committed: '8', exitCost: '8', useValue: '0' }))
    expect(r.ceiling.toFixed(2)).toBe('2.00')
    expect(r.floor.toFixed(2)).toBe('-7.20')
    expect(r.status).toBe('open')
  })

  it('C — take-or-pay, onerous, no exit: 6/8/exit 8 → ceiling -2.00, floor -7.20, open (seller pays)', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '6', committed: '8', exitCost: '8', useValue: '0' }))
    expect(r.ceiling.toFixed(2)).toBe('-2.00')
    expect(r.floor.toFixed(2)).toBe('-7.20')
    expect(r.status).toBe('open')
    expect(r.ceiling.gt(r.floor)).toBe(true) // the seller-pays-buyer range is real: -7.20 to -2.00
  })

  it('D — take-or-pay, onerous, cheap exit: 6/8/exit 1 → ceiling -2.00, floor -0.20, empty, gap 1.80', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '6', committed: '8', exitCost: '1', useValue: '0' }))
    expect(r.ceiling.toFixed(2)).toBe('-2.00')
    expect(r.floor.toFixed(2)).toBe('-0.20')
    expect(r.status).toBe('empty')
    expect(r.gap).not.toBeNull()
    expect(r.gap?.toFixed(2)).toBe('1.80')
  })
})

describe('domain/corridor — the two ends of the take-or-pay floor', () => {
  it('exit_cost 0 ⇒ floor = +fee (never pays to leave an obligation it can drop for free)', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '10', committed: '8', exitCost: '0', useValue: '0' }))
    expect(r.bestAlternative.toFixed(2)).toBe('0.00')
    expect(r.floor.toFixed(4)).toBe(r.sellerFeePerUnit.toFixed(4))
  })

  it('exit ≥ committed ⇒ floor = fee − committed (will pay up to the committed rate to be relieved)', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '10', committed: '8', exitCost: '20', useValue: '0' }))
    expect(r.bestAlternative.toFixed(2)).toBe('-8.00')
    expect(r.floor.toFixed(4)).toBe(r.sellerFeePerUnit.minus(new Decimal('8')).toFixed(4))
  })
})

describe('domain/corridor — waiver, buyer fee, exit-cost-unknown', () => {
  it('waiver ⇒ seller fee 0', () => {
    const r = corridor(base({ waiver: true }))
    expect(r.sellerFeePerUnit.toFixed(2)).toBe('0.00')
  })

  it('buyer fee only when rate > 0', () => {
    const zero = corridor(base({ buyerFeeRate: '0' }))
    expect(zero.buyerFeePerUnit.toFixed(2)).toBe('0.00')
    const some = corridor(base({ buyerFeeRate: '0.02' }))
    expect(some.buyerFeePerUnit.toFixed(2)).toBe('0.16') // 0.02 × committed(8)
  })

  it('exitCost null ⇒ exitCostUnknown flagged, floor falls back to committed − useValue unbounded', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '10', committed: '8', exitCost: null, useValue: '3' }))
    expect(r.exitCostUnknown).toBe(true)
    expect(r.bestAlternative.toFixed(2)).toBe('-5.00') // -(8-3)
  })

  it('exitCost null is not flagged for prepaid (the alternative is forfeiture regardless)', () => {
    const r = corridor(base({ structure: 'prepaid', exitCost: null }))
    expect(r.exitCostUnknown).toBe(false)
    expect(r.bestAlternative.toFixed(2)).toBe('0.00')
  })

  it('signed outputs use Decimal, including a negative ceiling in the onerous case', () => {
    const r = corridor(base({ structure: 'take_or_pay', listRate: '6', committed: '8', exitCost: '8', useValue: '0' }))
    expect(r.ceiling).toBeInstanceOf(Decimal)
    expect(r.floor).toBeInstanceOf(Decimal)
    expect(r.ceiling.isNegative()).toBe(true)
  })
})

describe('domain/corridor display helpers (20 §5 "Display")', () => {
  it('effectiveAllIn sums transfer + provider billing + buyer fee', () => {
    expect(effectiveAllIn('5', '8', '0.16').toFixed(2)).toBe('13.16')
  })
  it('netRecovery is negative when the seller pays', () => {
    expect(netRecovery('-5', '0.8').toFixed(2)).toBe('-5.80')
    expect(netRecovery('5', '0.8').toFixed(2)).toBe('4.20')
  })
})

describe('domain/corridor useValueFromForecast (critic §7 A7)', () => {
  it('caps at the committed rate when forecast consumption is at or above 100%', () => {
    expect(useValueFromForecast('1.2', '8').toFixed(2)).toBe('8.00')
    expect(useValueFromForecast('1', '8').toFixed(2)).toBe('8.00')
  })
  it('scales by the forecast fraction below 100%', () => {
    expect(useValueFromForecast('0.5', '8').toFixed(2)).toBe('4.00')
  })
})
