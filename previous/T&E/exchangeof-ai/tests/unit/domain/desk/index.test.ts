/* 05 §3 (plays table); 09 §6(a).7; §6(b).5; §6(c) step 3. */
import { describe, expect, it } from 'vitest'
import {
  azureExchangeBudget,
  playbookFor,
  type PlaybookCommitment,
} from '@/domain/desk'

const TODAY = '2026-09-14'

const base = (over: Partial<PlaybookCommitment> = {}): PlaybookCommitment => ({
  exchangeable: true,
  finalExchangeUsed: false,
  exchangePolicyCliff: '2027-02-01',
  finalExchangePurchasedBeforeCliff: false,
  scopeChangeable: true,
  portable: true,
  endsOn: '2027-06-01', // far enough out that the 90-day rule never binds by itself
  ...over,
})

function stepFor(steps: ReturnType<typeof playbookFor>, play: string) {
  const s = steps.find((s) => s.play === play)
  if (!s) throw new Error(`no step for ${play}`)
  return s
}

describe('domain/desk.playbookFor — ordering (09 §6(c) step 3)', () => {
  it('returns all six plays in the runbook sequence, internal_realloc first, consented_reassignment last', () => {
    const steps = playbookFor(base(), TODAY)
    expect(steps.map((s) => s.play)).toEqual([
      'internal_realloc', 'azure_exchange', 'openai_gc_repoint', 'vertex_scope_change', 'renegotiation', 'consented_reassignment',
    ])
    expect(steps.map((s) => s.seq)).toEqual([1, 2, 3, 4, 5, 6])
  })
  it('internal_realloc is always eligible', () => {
    expect(stepFor(playbookFor(base(), TODAY), 'internal_realloc').eligible).toBe(true)
  })
  it('carries the per-play cycle-time band from the 05 §3 table', () => {
    const steps = playbookFor(base(), TODAY)
    expect([stepFor(steps, 'internal_realloc').cycleWeeksMin, stepFor(steps, 'internal_realloc').cycleWeeksMax]).toEqual([2, 4])
    expect([stepFor(steps, 'azure_exchange').cycleWeeksMin, stepFor(steps, 'azure_exchange').cycleWeeksMax]).toEqual([4, 8])
    expect([stepFor(steps, 'vertex_scope_change').cycleWeeksMin, stepFor(steps, 'vertex_scope_change').cycleWeeksMax]).toEqual([6, 10])
    expect([stepFor(steps, 'openai_gc_repoint').cycleWeeksMin, stepFor(steps, 'openai_gc_repoint').cycleWeeksMax]).toEqual([4, 8])
    expect([stepFor(steps, 'renegotiation').cycleWeeksMin, stepFor(steps, 'renegotiation').cycleWeeksMax]).toEqual([8, 16])
    expect(stepFor(steps, 'consented_reassignment').cycleWeeksMin).toBeNull()
  })
})

describe('domain/desk.playbookFor — azure_exchange eligibility', () => {
  it('eligible well before the cliff, with days and budget to spare', () => {
    const s = stepFor(playbookFor(base(), TODAY), 'azure_exchange')
    expect(s.eligible).toBe(true)
    expect(s.refundInstrumentNote).toMatch(/original payment instrument/)
  })
  it('past the cliff with no final exchange purchased: refused', () => {
    const s = stepFor(playbookFor(base({ endsOn: '2027-08-01' }), '2027-03-01'), 'azure_exchange')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('past_cliff_no_final_exchange')
  })
  it('past the cliff WITH a final exchange purchased before it: still eligible', () => {
    const s = stepFor(
      playbookFor(base({ endsOn: '2027-08-01', finalExchangePurchasedBeforeCliff: true }), '2027-03-01'),
      'azure_exchange',
    )
    expect(s.eligible).toBe(true)
  })
  it('final_exchange_used refuses regardless of the cliff', () => {
    const s = stepFor(playbookFor(base({ finalExchangeUsed: true }), TODAY), 'azure_exchange')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('final_exchange_used')
  })
  it('under 90 days remaining refuses (09 §6(b).5)', () => {
    const s = stepFor(playbookFor(base({ endsOn: '2026-10-01' }), TODAY), 'azure_exchange') // ~17 days out
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('under_90_days')
  })
  it('exactly 90 days remaining is still eligible — the rule is "under" 90, not "at or under"', () => {
    const s = stepFor(playbookFor(base({ endsOn: '2026-12-13' }), TODAY), 'azure_exchange') // exactly 90 days
    expect(s.eligible).toBe(true)
  })
  it('an exhausted rolling-12-month budget refuses', () => {
    const s = stepFor(playbookFor(base({ azureRefundedLast12mUsd: '50000' }), TODAY), 'azure_exchange')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('budget_exhausted')
  })
  it('not exchangeable refuses before any other check', () => {
    const s = stepFor(playbookFor(base({ exchangeable: false }), TODAY), 'azure_exchange')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('not_exchangeable')
  })
})

describe('domain/desk.azureExchangeBudget — the $50,000 rolling-12-month cap', () => {
  it('full budget when nothing has been refunded', () => {
    const b = azureExchangeBudget('0')
    expect(b.capUsd.toFixed(2)).toBe('50000.00')
    expect(b.remainingUsd.toFixed(2)).toBe('50000.00')
    expect(b.exhausted).toBe(false)
  })
  it('exhausted at the cap', () => {
    expect(azureExchangeBudget('50000').exhausted).toBe(true)
  })
  it('never reports a negative remaining budget even over-refunded', () => {
    const b = azureExchangeBudget('60000')
    expect(b.remainingUsd.toFixed(2)).toBe('0.00')
    expect(b.exhausted).toBe(true)
  })
})

describe('domain/desk.playbookFor — vertex_scope_change eligibility', () => {
  it('eligible when scope-changeable with ≥90 days remaining', () => {
    expect(stepFor(playbookFor(base(), TODAY), 'vertex_scope_change').eligible).toBe(true)
  })
  it('refuses when not scope-changeable', () => {
    const s = stepFor(playbookFor(base({ scopeChangeable: false }), TODAY), 'vertex_scope_change')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('not_scope_changeable')
  })
  it('refuses under 90 days remaining, same rule as azure_exchange (09 §6(b).5)', () => {
    const s = stepFor(playbookFor(base({ endsOn: '2026-10-01' }), TODAY), 'vertex_scope_change')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('under_90_days')
  })
})

describe('domain/desk.playbookFor — openai_gc_repoint eligibility', () => {
  it('eligible when portable', () => {
    expect(stepFor(playbookFor(base(), TODAY), 'openai_gc_repoint').eligible).toBe(true)
  })
  it('refuses when not portable', () => {
    const s = stepFor(playbookFor(base({ portable: false }), TODAY), 'openai_gc_repoint')
    expect(s.eligible).toBe(false)
    expect(s.reasonCode).toBe('not_portable')
  })
})

describe('domain/desk.playbookFor — renegotiation and consented_reassignment', () => {
  it('renegotiation is always eligible (advisory/service work)', () => {
    expect(stepFor(playbookFor(base(), TODAY), 'renegotiation').eligible).toBe(true)
  })
  it('consented_reassignment is last and notes it opens a listing in intake', () => {
    const s = stepFor(playbookFor(base(), TODAY), 'consented_reassignment')
    expect(s.eligible).toBe(true)
    expect(s.seq).toBe(6)
    expect(s.detail).toMatch(/market\.listing in intake/)
  })
})
