/* A deal's one next step (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2): the table the deal
   sheet and the Deals table's "Next step" both read, so the two never disagree. And the recovery a
   reader may confirm is never their own (SEC-009). */
import { describe, expect, it } from 'vitest'

import { confirmableRecovery, dealStep, type DealNextFacts } from '@/components/desk/deal-next'

const guard = (passed: boolean) => ({ passed, missing: [] }) as unknown as DealNextFacts['baselineGuard']
const recovery = (id: string, confirmed: boolean, recordedBy: string) =>
  ({ id, kind: 'reallocated', amount: '5000', currency: 'USD', evidenceUri: 'x', occurredOn: '2026-09-10', recordedAt: '', recordedBy, confirmed, confirmedBy: null, confirmedAt: null }) as DealNextFacts['recoveryEvents'][number]

function deal(over: Partial<DealNextFacts>): DealNextFacts {
  return { stage: 'engaged', baselineGuard: guard(true), baselineDocumentId: 'doc', baselineSignedAt: '2026-09-02T00:00:00.000Z', recoveryEvents: [], feeDue: null, ...over }
}

describe('dealStep (A6 §6.2)', () => {
  it('asks for the baseline document first, then its freeze', () => {
    expect(dealStep(deal({ baselineGuard: guard(false), baselineDocumentId: null, baselineSignedAt: null }))).toBe('generate')
    expect(dealStep(deal({ baselineGuard: guard(false), baselineSignedAt: null }))).toBe('freeze')
  })

  it('records a recovery once the baseline is frozen and nothing is recovered yet', () => {
    expect(dealStep(deal({}))).toBe('recover')
  })

  it('waits for a second person on an unconfirmed recovery before anything else', () => {
    expect(dealStep(deal({ recoveryEvents: [recovery('a', false, 'u1')], feeDue: '100' }))).toBe('confirm')
  })

  it('issues the invoice when a fee is due on confirmed recoveries', () => {
    expect(dealStep(deal({ recoveryEvents: [recovery('a', true, 'u1')], feeDue: '100' }))).toBe('invoice')
    expect(dealStep(deal({ recoveryEvents: [recovery('a', true, 'u1')], feeDue: '0' }))).toBe('recover')
  })

  it('ends at realised and at closed as lost', () => {
    expect(dealStep(deal({ stage: 'realised' }))).toBe('realised')
    expect(dealStep(deal({ stage: 'closed_lost', baselineGuard: guard(false) }))).toBe('lost')
  })
})

describe('confirmableRecovery (SEC-009)', () => {
  it('offers the first unconfirmed recovery someone else recorded, never the reader’s own', () => {
    const d = { recoveryEvents: [recovery('mine', false, 'me'), recovery('theirs', false, 'them'), recovery('done', true, 'them')] }
    expect(confirmableRecovery(d, 'me')?.id).toBe('theirs')
    expect(confirmableRecovery({ recoveryEvents: [recovery('mine', false, 'me')] }, 'me')).toBeNull()
  })
})
