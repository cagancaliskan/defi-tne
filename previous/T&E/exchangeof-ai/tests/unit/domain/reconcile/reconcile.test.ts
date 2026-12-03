import { describe, expect, it } from 'vitest'
import { deskFeeRecompute, reconcileMonth, threeWay, VERSION } from '@/domain/reconcile'

describe('domain/reconcile', () => {
  it('carries a version', () => {
    expect(VERSION).toBe('reconcile-v0')
  })

  describe('reconcileMonth (16 §5.3 check 10)', () => {
    it('0.4% passes, 1.9% warns, 2.1% blocks', () => {
      const pass = reconcileMonth('10040', '10000') // 0.4%
      expect(pass.deltaPct.toString()).toBe('0.4')
      expect(pass.verdict).toBe('pass')

      const warn = reconcileMonth('10190', '10000') // 1.9%
      expect(warn.deltaPct.toString()).toBe('1.9')
      expect(warn.verdict).toBe('warn')

      const block = reconcileMonth('10210', '10000') // 2.1%
      expect(block.deltaPct.toString()).toBe('2.1')
      expect(block.verdict).toBe('block')
    })

    it('boundary values are inclusive (≤0.5 pass, ≤2 warn)', () => {
      expect(reconcileMonth('10005', '10000').verdict).toBe('pass') // exactly 0.5%
      expect(reconcileMonth('10200', '10000').verdict).toBe('warn') // exactly 2.0%
      expect(reconcileMonth('10200.01', '10000').verdict).toBe('block')
    })

    it('handles a zero stated invoice without dividing by zero', () => {
      expect(reconcileMonth('0', '0').verdict).toBe('pass')
      expect(reconcileMonth('5', '0').verdict).toBe('block')
    })
  })

  describe('threeWay (05 §4.4)', () => {
    it('$0.01 apart is not a break; $0.011 apart is', () => {
      const noBreak = threeWay(
        [{ counterparty: 'northwind', amount: '1000.00', currency: 'USD' }],
        [{ counterparty: 'northwind', amount: '1000.01', currency: 'USD' }],
        [{ counterparty: 'northwind', amount: '1000.00', currency: 'USD' }],
      )
      expect(noBreak).toEqual([])

      const broke = threeWay(
        [{ counterparty: 'northwind', amount: '1000.000', currency: 'USD' }],
        [{ counterparty: 'northwind', amount: '1000.011', currency: 'USD' }],
        [{ counterparty: 'northwind', amount: '1000.000', currency: 'USD' }],
      )
      expect(broke).toHaveLength(1)
      expect(broke[0].counterparty).toBe('northwind')
      expect(broke[0].ledgerVsProcessor?.toString()).toBe('0.011')
      expect(broke[0].ledgerVsProviderBilling).toBeNull()
    })

    it('a break on one counterparty never touches another', () => {
      const breaks = threeWay(
        [
          { counterparty: 'northwind', amount: '500.00', currency: 'USD' },
          { counterparty: 'anadolu', amount: '200.00', currency: 'TRY' },
        ],
        [
          { counterparty: 'northwind', amount: '500.50', currency: 'USD' }, // breaks
          { counterparty: 'anadolu', amount: '200.00', currency: 'TRY' }, // clean
        ],
        [
          { counterparty: 'northwind', amount: '500.00', currency: 'USD' },
          { counterparty: 'anadolu', amount: '200.00', currency: 'TRY' },
        ],
      )
      expect(breaks.map((b) => b.counterparty)).toEqual(['northwind'])
    })
  })

  describe('deskFeeRecompute (Invariant 19)', () => {
    it('1.0% delta is not blocked, 1.01% is blocked', () => {
      const notBlocked = deskFeeRecompute('100', '101', '1', '0', '1000000')
      expect(notBlocked.deltaPct.toString()).toBe('1')
      expect(notBlocked.blocked).toBe(false)

      const blocked = deskFeeRecompute('100', '101.01', '1', '0', '1000000')
      expect(blocked.deltaPct.toString()).toBe('1.01')
      expect(blocked.blocked).toBe(true)
    })

    it('clamps both fees to [floor, cap]', () => {
      const r = deskFeeRecompute('1000', '1000', '0.5', '10', '100')
      // 1000*0.5 = 500, clamped to the 100 cap
      expect(r.fee.toString()).toBe('100')
      expect(r.recomputeFee.toString()).toBe('100')
      expect(r.blocked).toBe(false)

      const r2 = deskFeeRecompute('1', '1', '0.5', '10', '100')
      // 1*0.5 = 0.5, clamped up to the 10 floor
      expect(r2.fee.toString()).toBe('10')
    })
  })
})
