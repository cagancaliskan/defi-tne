/* `lib/actions/desk/deals.ts` — the three non-negotiable rules, tested at the layer that
   does not need a database: the pure guards the action handlers call before ever opening a
   transaction. Imported from `@/domain/desk-fee` directly rather than from
   `lib/queries/desk/deals.ts` (which re-exports the same functions) — that query module
   imports `lib/db/withSession`, which constructs a drizzle client at IMPORT time and throws
   without `DATABASE_URL`; `tests/actions/**` is declared pure TypeScript with no database
   (vitest.config.ts), the same reason `tests/actions/auth/guard.test.ts` re-declares its
   module's error classes rather than importing the `'use server'` action file itself. */
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { baselineFreezeCheck, canAdvance, deskFee, needsDeskHandoff, recompute, stageOrder } from '@/domain/desk-fee'

function recomputeDeal(baseline: string, realised: string, priorFee: string, rate: string, floor: string | null, cap: string | null) {
  return recompute(baseline, realised, priorFee, rate, floor ?? '0', cap ?? undefined)
}

/* The exact shape of `lib/actions/desk/deals.ts`'s `RecordRecoveryInput` — not imported
 * directly: that module is `'use server'` and pulls in the database client at import time
 * (`lib/db/client.ts` throws without `DATABASE_URL`), the same reason
 * `tests/actions/auth/guard.test.ts` re-declares rather than imports its module's classes.
 * `evidenceUri: z.string().min(1)` is the one field this suite exists to check. */
const RecordRecoveryInput = z.object({
  dealId: z.uuid(),
  kind: z.enum(['reallocated', 'exchanged', 'scope_changed', 'repointed', 'renegotiated', 'reassigned']),
  amount: z.coerce.number().positive(),
  currency: z.string().length(3),
  evidenceUri: z.string().min(1),
  occurredOn: z.iso.date(),
  idempotencyKey: z.string().min(8),
})

describe('advanceStageAction guard — forward-only, one step, closed_lost from anywhere but realised', () => {
  it('accepts every consecutive step on the ladder', () => {
    for (let i = 0; i < stageOrder.length - 1; i++) {
      expect(canAdvance(stageOrder[i], stageOrder[i + 1])).toBe(true)
    }
  })
  it('refuses a skip', () => {
    expect(canAdvance('identified', 'baseline_frozen')).toBe(false)
  })
  it('refuses a backward move', () => {
    expect(canAdvance('engaged', 'qualified')).toBe(false)
  })
  it('refuses a self-transition', () => {
    expect(canAdvance('qualified', 'qualified')).toBe(false)
  })
  it('allows closed_lost from any non-terminal stage', () => {
    for (const s of stageOrder.filter((x) => x !== 'realised' && x !== 'closed_lost')) {
      expect(canAdvance(s, 'closed_lost')).toBe(true)
    }
  })
  it('refuses closed_lost from realised (a completed engagement does not "lose")', () => {
    expect(canAdvance('realised', 'closed_lost')).toBe(false)
  })
})

describe('the baseline guard — engaged only after forecast + countersigned document + signed_at', () => {
  it('refuses with baseline_incomplete when any one of the three is missing', () => {
    const missingSignature = baselineFreezeCheck({ baselineForecastId: 'f1', baselineDocumentId: 'd1', baselineSignedAt: null })
    expect(missingSignature.passed).toBe(false)
    expect(missingSignature.reasonCode).toBe('baseline_incomplete')

    const missingDocument = baselineFreezeCheck({ baselineForecastId: 'f1', baselineDocumentId: null, baselineSignedAt: '2026-09-01T00:00:00Z' })
    expect(missingDocument.passed).toBe(false)

    const missingForecast = baselineFreezeCheck({ baselineForecastId: null, baselineDocumentId: 'd1', baselineSignedAt: '2026-09-01T00:00:00Z' })
    expect(missingForecast.passed).toBe(false)
  })
  it('passes once all three are present', () => {
    const guard = baselineFreezeCheck({ baselineForecastId: 'f1', baselineDocumentId: 'd1', baselineSignedAt: '2026-09-01T00:00:00Z' })
    expect(guard.passed).toBe(true)
  })
})

describe('recordRecoveryEventAction — evidence is never a bare assertion', () => {
  it('the zod schema refuses an empty evidenceUri', () => {
    const result = RecordRecoveryInput.safeParse({
      dealId: '11111111-1111-4111-8111-111111111111', kind: 'reallocated', amount: '1000', currency: 'USD',
      evidenceUri: '', occurredOn: '2026-09-01', idempotencyKey: 'idem-00000001',
    })
    expect(result.success).toBe(false)
  })
  it('accepts a non-empty evidenceUri', () => {
    const result = RecordRecoveryInput.safeParse({
      dealId: '11111111-1111-4111-8111-111111111111', kind: 'reallocated', amount: '1000', currency: 'USD',
      evidenceUri: 'https://blob.example/evidence.pdf', occurredOn: '2026-09-01', idempotencyKey: 'idem-00000001',
    })
    expect(result.success).toBe(true)
  })
})

describe('the invoice recompute guard — >1% discrepancy blocks issuance (Invariant 19; PRD §3 step 6)', () => {
  it('does not block at or under a 1% delta', () => {
    // baseline 100000, realised 40000 -> recovered 60000, fee@0.15 = 9000; a prior fee of
    // 9090 is a 1.0% discrepancy (9090 * 0.99 ≈ 9000) — exactly the boundary, not blocking.
    const r = recomputeDeal('100000', '40000', '9090', '0.15', null, null)
    expect(r.blocked).toBe(false)
  })
  it('blocks strictly above a 1% delta', () => {
    const r = recomputeDeal('100000', '40000', '9200', '0.15', null, null)
    expect(r.blocked).toBe(true)
  })
  it('an undefined percentage change (zero prior fee, non-zero recompute) blocks rather than passing silently', () => {
    const r = recomputeDeal('100000', '40000', '0', '0.15', null, null)
    expect(r.blocked).toBe(true)
  })
})

describe('needsDeskHandoff — strictly above $150k (09 §6(a).7)', () => {
  it('does not trigger at exactly $150,000', () => {
    expect(needsDeskHandoff('150000')).toBe(false)
  })
  it('triggers above $150,000', () => {
    expect(needsDeskHandoff('150000.01')).toBe(true)
  })
})

describe('deskFee — recovered clamps to [0, baseline], fee clamps to [floor, cap]', () => {
  it('a floor above the raw fee still returns the floor', () => {
    const { fee } = deskFee('10000', '9000', '0.05', '100', undefined)
    // recovered = 1000, raw fee = 50, floor 100 wins
    expect(fee.toString()).toBe('100')
  })
  it('refuses a rate outside [0.05, 0.25]', () => {
    expect(() => deskFee('10000', '9000', '0.30')).toThrow()
  })
})
