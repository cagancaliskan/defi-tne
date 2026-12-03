/* PRD §3 (success-fee schema block); 09 §6(a).7; 09 §6(c) step 2. */
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import {
  HANDOFF_THRESHOLD_USD,
  baselineFreezeCheck,
  baselineRequired,
  canAdvance,
  deskFee,
  invoiceDue,
  needsDeskHandoff,
  recompute,
  recomputeDue,
  stageOrder,
  type BaselineFreezeCtx,
} from '@/domain/desk-fee'

describe('domain/desk-fee.deskFee — recovered = clamp(baseline − realised, 0, baseline); fee = clamp(rate × recovered, floor, cap)', () => {
  it('the textbook case: baseline 100k, realised 40k, rate 15% ⇒ recovered 60k, fee 9k', () => {
    const r = deskFee('100000', '40000', '0.15')
    expect(r.recovered.toFixed(2)).toBe('60000.00')
    expect(r.fee.toFixed(2)).toBe('9000.00')
  })
  it('realised > baseline ⇒ recovered clamps to 0, fee 0', () => {
    const r = deskFee('100000', '150000', '0.15')
    expect(r.recovered.toFixed(2)).toBe('0.00')
    expect(r.fee.toFixed(2)).toBe('0.00')
  })
  it('a cap limits the fee even when rate × recovered exceeds it', () => {
    const r = deskFee('1000000', '0', '0.25', '0', '100000')
    expect(r.recovered.toFixed(2)).toBe('1000000.00')
    expect(r.fee.toFixed(2)).toBe('100000.00') // 25% × 1,000,000 = 250,000, capped to 100,000
  })
  it('a floor raises the fee even when rate × recovered is below it', () => {
    const r = deskFee('1000', '900', '0.15', '500')
    expect(r.fee.toFixed(2)).toBe('500.00') // 15% × 100 = 15, floored to 500
  })
  it('rate 0.26 is refused — outside [0.05, 0.25]', () => {
    expect(() => deskFee('100000', '0', '0.26')).toThrow(/outside \[0\.05, 0\.25\]/)
  })
  it('rate 0.04 is refused — below the floor of the band', () => {
    expect(() => deskFee('100000', '0', '0.04')).toThrow(/outside \[0\.05, 0\.25\]/)
  })
  it('the boundary rates 0.05 and 0.25 are both accepted', () => {
    expect(() => deskFee('1000', '0', '0.05')).not.toThrow()
    expect(() => deskFee('1000', '0', '0.25')).not.toThrow()
  })
  it('default rate is 0.15 (intra-group reallocation)', () => {
    const withDefault = deskFee('1000', '0')
    const explicit = deskFee('1000', '0', '0.15')
    expect(withDefault.fee.toFixed(6)).toBe(explicit.fee.toFixed(6))
  })
})

describe('domain/desk-fee.recompute — |delta| > 1% blocks issuance (PRD §3 step 6; Invariant 19)', () => {
  it('an identical recompute is never blocked', () => {
    const r = recompute('100000', '40000', '9000', '0.15')
    expect(r.deltaPct.toFixed(4)).toBe('0.0000')
    expect(r.blocked).toBe(false)
  })
  it('a delta over 1% (1.12%) blocks', () => {
    // fee = 9000 (100000 baseline, 40000 realised, 15% rate); prior 8900 ⇒
    // |9000 − 8900| / 8900 × 100 = 1.1236…%
    const r = recompute('100000', '40000', '8900', '0.15')
    expect(r.deltaPct.toFixed(4)).toBe('1.1236')
    expect(r.blocked).toBe(true)
  })
  it('exactly 1.00% does not block — the rule is strictly greater-than', () => {
    // fee 9000, prior such that |9000 - prior| / prior = 0.01 exactly ⇒ prior = 9000/1.01
    const prior = new Decimal('9000').div('1.01').toString()
    const r = recompute('100000', '40000', prior, '0.15')
    expect(r.deltaPct.toFixed(2)).toBe('1.00')
    expect(r.blocked).toBe(false)
  })
  it('a zero prior fee against a nonzero recompute is treated as blocked, not as "no prior to compare"', () => {
    const r = recompute('100000', '40000', '0', '0.15')
    expect(r.blocked).toBe(true)
  })
  it('a zero prior fee against a zero recompute is not blocked', () => {
    const r = recompute('100000', '100000', '0', '0.15')
    expect(r.blocked).toBe(false)
  })
})

describe('domain/desk-fee.baselineFreezeCheck — forecast + countersigned document + signed_at (05 §3 rule 1; PRD §3 CHECK)', () => {
  const complete: BaselineFreezeCtx = {
    baselineForecastId: 'forecast-1',
    baselineDocumentId: 'doc-1',
    baselineSignedAt: '2026-09-14T09:00:00.000Z',
  }
  it('passes when all three are present', () => {
    expect(baselineFreezeCheck(complete).passed).toBe(true)
  })
  it('fails when the forecast is missing', () => {
    expect(baselineFreezeCheck({ ...complete, baselineForecastId: null }).passed).toBe(false)
  })
  it('fails when the countersigned document is missing', () => {
    expect(baselineFreezeCheck({ ...complete, baselineDocumentId: null }).passed).toBe(false)
  })
  it('fails when signed_at is missing', () => {
    const r = baselineFreezeCheck({ ...complete, baselineSignedAt: null })
    expect(r.passed).toBe(false)
    expect(r.reasonCode).toBe('baseline_incomplete')
  })
})

describe('domain/desk-fee.stageOrder / canAdvance — forward-only except → closed_lost', () => {
  it('stageOrder is the DEAL_STAGE ladder with closed_lost excluded', () => {
    expect(stageOrder).toEqual([
      'identified', 'qualified', 'baseline_frozen', 'engaged', 'provider_submitted', 'provider_approved', 'realised',
    ])
  })
  it('every adjacent forward step is allowed', () => {
    for (let i = 0; i < stageOrder.length - 1; i++) {
      expect(canAdvance(stageOrder[i]!, stageOrder[i + 1]!)).toBe(true)
    }
  })
  it('a backward move is refused', () => {
    expect(canAdvance('engaged', 'qualified')).toBe(false)
  })
  it('a skip is refused', () => {
    expect(canAdvance('identified', 'engaged')).toBe(false)
  })
  it('a self-transition is refused', () => {
    expect(canAdvance('engaged', 'engaged')).toBe(false)
  })
  it('closed_lost is reachable from any non-terminal stage', () => {
    for (const s of stageOrder) {
      if (s === 'realised') continue
      expect(canAdvance(s, 'closed_lost')).toBe(true)
    }
  })
  it('closed_lost is not reachable from realised — a completed engagement does not lose', () => {
    expect(canAdvance('realised', 'closed_lost')).toBe(false)
  })
  it('nothing advances out of closed_lost', () => {
    expect(canAdvance('closed_lost', 'identified')).toBe(false)
    expect(canAdvance('closed_lost', 'closed_lost')).toBe(false)
  })
})

describe('domain/desk-fee.baselineRequired — agrees with 0018 and with canAdvance', () => {
  it('a deal lost before engagement needs no baseline, and canAdvance allows that move (P5-B request 5)', () => {
    for (const from of ['identified', 'qualified', 'baseline_frozen'] as const) {
      expect(canAdvance(from, 'closed_lost')).toBe(true)
      expect(baselineRequired(from, 'closed_lost')).toBe(false)
    }
    expect(baselineRequired(null, 'closed_lost')).toBe(false)
  })
  it('a deal lost after engagement keeps its baseline', () => {
    for (const from of ['engaged', 'provider_submitted', 'provider_approved'] as const) {
      expect(canAdvance(from, 'closed_lost')).toBe(true)
      expect(baselineRequired(from, 'closed_lost')).toBe(true)
    }
  })
  it('every ladder stage from engaged on needs one; every stage before it does not', () => {
    const engaged = stageOrder.indexOf('engaged')
    stageOrder.forEach((to, i) => {
      expect(baselineRequired(i === 0 ? null : stageOrder[i - 1]!, to), to).toBe(i >= engaged)
    })
  })
})

describe('domain/desk-fee — the $150k handoff threshold (09 §6(a).7)', () => {
  it('the constant is 150,000 USD', () => {
    expect(HANDOFF_THRESHOLD_USD.toFixed(2)).toBe('150000.00')
  })
  it('strictly above 150k triggers a handoff', () => {
    expect(needsDeskHandoff('150001')).toBe(true)
  })
  it('exactly 150k does not — the corpus says "above"', () => {
    expect(needsDeskHandoff('150000')).toBe(false)
  })
  it('below 150k does not', () => {
    expect(needsDeskHandoff('50000')).toBe(false)
  })
})

/* SECURITY-R1 SEC-009. An invoice bills the fee to date less everything already issued. The
   defect it retires: every click billed the whole cumulative fee again (a second identical
   invoice passed its recompute at 0 %), and a legitimate top-up after a new recovery was
   blocked (the new cumulative fee is more than 1 % above the last invoice). */
describe('domain/desk-fee.invoiceDue — only what is new is billed (SEC-009)', () => {
  it('the first invoice bills the whole fee to date', () => {
    const r = invoiceDue('100000', '40000', [], '0.15')
    expect(r.recovered.toFixed(2)).toBe('60000.00')
    expect(r.feeToDate.toFixed(2)).toBe('9000.00')
    expect(r.issuedToDate.toFixed(2)).toBe('0.00')
    expect(r.due.toFixed(2)).toBe('9000.00')
  })
  it('a second invoice with nothing new bills nothing — the duplicate is gone', () => {
    const r = invoiceDue('100000', '40000', ['9000'], '0.15')
    expect(r.due.isZero()).toBe(true)
  })
  it('a new recovery bills only the top-up, however much larger than the last invoice it is', () => {
    // 60k recovered and invoiced (9k); then 20k more is recovered: the fee to date is 12k.
    const r = invoiceDue('100000', '20000', ['9000'], '0.15')
    expect(r.feeToDate.toFixed(2)).toBe('12000.00')
    expect(r.due.toFixed(2)).toBe('3000.00')
    // The old recompute compared 12k with the 9k invoice and blocked: 33 % > 1 %.
    expect(recompute('100000', '20000', '9000', '0.15').blocked).toBe(true)
    // What is billed now is recomputed on the amount billed, and passes.
    expect(recomputeDue(r.due, '3000').blocked).toBe(false)
  })
  it('more issued than earned is nothing to bill, never a negative invoice', () => {
    const r = invoiceDue('100000', '60000', ['9000'], '0.15')
    expect(r.feeToDate.toFixed(2)).toBe('6000.00')
    expect(r.due.isNegative()).toBe(true)
  })
  it('the floor is billed once, on the first invoice', () => {
    expect(invoiceDue('100000', '100000', [], '0.15', '500').due.toFixed(2)).toBe('500.00')
    expect(invoiceDue('100000', '100000', ['500'], '0.15', '500').due.isZero()).toBe(true)
  })
  it('the cap bounds the fee to date, not each invoice', () => {
    expect(invoiceDue('100000', '0', ['4000'], '0.15', '0', '5000').due.toFixed(2)).toBe('1000.00')
  })
  it('the fee to date is rounded to six places, the column\'s precision, so a residue never reads as new', () => {
    // 0.15 × 0.0000033 = 0.000000495 → 0.000000 at six places.
    const r = invoiceDue('1.0000033', '1', [], '0.15')
    expect(r.feeToDate.toString()).toBe('0')
    expect(r.due.lte(0)).toBe(true)
  })
})

describe('domain/desk-fee.recomputeDue — the independent recompute of what this invoice bills', () => {
  it('agreement passes; exactly 1 % passes; more than 1 % blocks', () => {
    expect(recomputeDue('3000', '3000').blocked).toBe(false)
    expect(recomputeDue('3000', '3030').blocked).toBe(false)
    expect(recomputeDue('3000', '3030.03').blocked).toBe(true)
    expect(recomputeDue('3000', '2969').blocked).toBe(true)
  })
  it('an undefined percentage blocks: nothing billed here, something by the second reader', () => {
    expect(recomputeDue('0', '1').blocked).toBe(true)
    expect(recomputeDue('0', '0').blocked).toBe(false)
  })
  it('returns the delta as a Decimal percentage', () => {
    expect(recomputeDue('200', '201').deltaPct.equals(new Decimal('0.5'))).toBe(true)
  })
})
