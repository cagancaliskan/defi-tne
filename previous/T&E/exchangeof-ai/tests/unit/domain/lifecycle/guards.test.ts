import { describe, expect, it } from 'vitest'
import { dec, ZERO } from '@/domain/decimal'
import {
  allPassed,
  expiredRefundPolicy,
  gAttested,
  gConsented,
  gExecuted,
  gFailedExecution,
  gKyb,
  gListed,
  gPrecheck,
  gRefunded,
  gRejected,
  gWithdrawnFromMatched,
  minRemainingDaysRule,
} from '@/domain/lifecycle/guards'

const NOW = '2026-09-14T09:00:00.000Z'

describe('domain/lifecycle guards — listing', () => {
  it('g_attested (0402): a fresh poll, and nothing else — no Order Form, no second person', () => {
    const ok = gAttested({ now: NOW, attestationPoll: { polledAt: '2026-09-14T00:00:00.000Z', ok: true } }) // 9h old
    expect(allPassed(ok)).toBe(true)
    expect(ok.map((g) => g.guard)).toEqual(['g_attested.fresh_poll'])

    const stale = gAttested({ now: NOW, attestationPoll: { polledAt: '2026-09-12T00:00:00.000Z', ok: true } }) // >24h old
    expect(allPassed(stale)).toBe(false)

    expect(allPassed(gAttested({ now: NOW }))).toBe(false)
    expect(allPassed(gAttested({ now: NOW, attestationPoll: { polledAt: NOW, ok: false } }))).toBe(false)
  })

  it('g_kyb: T2+ tier and an active trusted payout account', () => {
    expect(allPassed(gKyb({ seller: { kybTier: 'T2', hasActiveTrustedPayoutAccount: true } }))).toBe(true)
    expect(allPassed(gKyb({ seller: { kybTier: 'T1', hasActiveTrustedPayoutAccount: true } }))).toBe(false)
    expect(allPassed(gKyb({ seller: { kybTier: 'T2', hasActiveTrustedPayoutAccount: false } }))).toBe(false)
    expect(allPassed(gKyb({ seller: { kybTier: 'T3', hasActiveTrustedPayoutAccount: true } }))).toBe(true)
  })

  it('minRemainingDaysRule: ≥120 days required until the consent cycle is measured', () => {
    expect(minRemainingDaysRule('2027-01-13', '2026-09-14', false).passed).toBe(true) // exactly 121 days
    const boundary = minRemainingDaysRule('2027-01-12', '2026-09-14', false) // 120 days exactly
    expect(boundary.passed).toBe(true)
    const under = minRemainingDaysRule('2026-12-01', '2026-09-14', false) // 78 days
    expect(under.passed).toBe(false)
    expect(under.reasonCode).toBe('under_120_days')
    // waived once the consent cycle is measured, regardless of how few days remain
    expect(minRemainingDaysRule('2026-09-20', '2026-09-14', true).passed).toBe(true)
  })

  it('g_precheck bundles consent authority, refusal-in-writing, the 120-day rule and provenance', () => {
    const base = {
      today: '2026-09-14',
      expiresOn: '2027-06-01', // well over 120 days out
      consentCycleKnown: false,
      consentAuthorityActive: true,
      instrumentRefusedInWriting: false,
      provenanceDeclaration: { present: true, routedToRejection: false },
    }
    expect(allPassed(gPrecheck(base))).toBe(true)
    expect(allPassed(gPrecheck({ ...base, consentAuthorityActive: false }))).toBe(false)
    expect(allPassed(gPrecheck({ ...base, instrumentRefusedInWriting: true }))).toBe(false)
    expect(allPassed(gPrecheck({ ...base, provenanceDeclaration: { present: false, routedToRejection: false } }))).toBe(false)
    expect(allPassed(gPrecheck({ ...base, provenanceDeclaration: { present: true, routedToRejection: true } }))).toBe(false)
  })

  it('g_listed: corridor open, screen green (or approved amber with a distress attestation), fresh poll, not suspended', () => {
    const green = {
      now: NOW,
      attestationPoll: { polledAt: NOW, ok: true },
      corridorStatus: 'open' as const,
      screenBand: 'green' as const,
      screenReviewApproved: false,
      distressAttestationPresent: false,
      sellerSuspended: false,
    }
    expect(allPassed(gListed(green))).toBe(true)

    const amberApproved = { ...green, screenBand: 'amber' as const, screenReviewApproved: true, distressAttestationPresent: true }
    expect(allPassed(gListed(amberApproved))).toBe(true)

    const amberUnapproved = { ...green, screenBand: 'amber' as const, screenReviewApproved: false, distressAttestationPresent: true }
    expect(allPassed(gListed(amberUnapproved))).toBe(false)

    const red = { ...green, screenBand: 'red' as const }
    expect(allPassed(gListed(red))).toBe(false)

    const emptyCorridor = { ...green, corridorStatus: 'empty' as const }
    expect(allPassed(gListed(emptyCorridor))).toBe(false)
    expect(gListed(emptyCorridor)[0]?.reasonCode).toBe('corridor_empty')

    const suspendedSeller = { ...green, sellerSuspended: true }
    expect(allPassed(gListed(suspendedSeller))).toBe(false)
  })

  it('g_listed (0402): a source declaration under review holds the offer until it is cleared', () => {
    const base = {
      now: NOW,
      attestationPoll: { polledAt: NOW, ok: true },
      corridorStatus: 'open' as const,
      screenBand: 'green' as const,
      screenReviewApproved: false,
      distressAttestationPresent: false,
      sellerSuspended: false,
    }
    expect(allPassed(gListed(base))).toBe(true)
    expect(allPassed(gListed({ ...base, provenanceReviewPending: false }))).toBe(true)
    const held = gListed({ ...base, provenanceReviewPending: true })
    expect(allPassed(held)).toBe(false)
    expect(held.find((g) => !g.passed)).toMatchObject({ guard: 'g_listed.provenance_review', reasonCode: 'provenance_review_pending' })
    // The SQL order: corridor, screen, the review, the poll, the suspension.
    expect(held.map((g) => g.guard)).toEqual(['g_listed.corridor_open', 'g_listed.screen_ok', 'g_listed.provenance_review', 'g_listed.fresh_poll', 'g_listed.seller_not_suspended'])
  })

  it('g_rejected only accepts the documented reason codes', () => {
    expect(allPassed(gRejected({ reasonCode: 'kyb_failed' }))).toBe(true)
    expect(allPassed(gRejected({ reasonCode: 'under_120_days' }))).toBe(true)
    // @ts-expect-error — not a member of REJECTED_REASON_CODES
    expect(allPassed(gRejected({ reasonCode: 'made_up_reason' }))).toBe(false)
  })
})

describe('domain/lifecycle guards — slice', () => {
  it('g_consented requires both a consent instrument and funds collected', () => {
    expect(allPassed(gConsented({ consentInstrumentPresent: true, fundsCollectedAt: NOW }))).toBe(true)
    expect(allPassed(gConsented({ consentInstrumentPresent: true, fundsCollectedAt: null }))).toBe(false)
    expect(allPassed(gConsented({ consentInstrumentPresent: false, fundsCollectedAt: NOW }))).toBe(false)
  })

  it('g_executed requires a three-op confirmation; lateness is advisory, never blocking', () => {
    const onTime = gExecuted({
      now: NOW,
      consentedAt: '2026-09-01T00:00:00.000Z',
      executionConfirmation: { present: true, threeOps: true, executedAt: '2026-09-10T00:00:00.000Z' },
      deadline: '2026-09-15', // consentedAt + 10bd
    })
    expect(allPassed(onTime)).toBe(true)

    const late = gExecuted({
      now: NOW,
      consentedAt: '2026-09-01T00:00:00.000Z',
      executionConfirmation: { present: true, threeOps: true, executedAt: '2026-09-20T00:00:00.000Z' },
      deadline: '2026-09-15',
    })
    expect(allPassed(late)).toBe(true) // advisory only — never refuses the transition
    expect(late.find((r) => r.guard.includes('advisory'))?.detail).toContain('late')

    const missingConfirmation = gExecuted({
      now: NOW,
      consentedAt: '2026-09-01T00:00:00.000Z',
      executionConfirmation: null,
      deadline: '2026-09-15',
    })
    expect(allPassed(missingConfirmation)).toBe(false)
  })

  it('g_withdrawn_from_matched requires the buyer\'s documented costs to be paid', () => {
    expect(allPassed(gWithdrawnFromMatched({ buyerDocumentedCostsPaid: true }))).toBe(true)
    expect(allPassed(gWithdrawnFromMatched({ buyerDocumentedCostsPaid: false }))).toBe(false)
  })

  it('expired-from-consented refunds in full and charges zero fee', () => {
    const { refundAmount, fee } = expiredRefundPolicy(dec('1250.50'), ZERO)
    expect(refundAmount.toString()).toBe('1250.5')
    expect(fee.eq(ZERO)).toBe(true)
    const nothingCollected = expiredRefundPolicy(null, ZERO)
    expect(nothingCollected.refundAmount.eq(ZERO)).toBe(true)
  })

  it('g_failed_execution fires only once 10 business days have passed with no confirmation', () => {
    const stillWithinWindow = gFailedExecution({ today: '2026-09-10', deadline: '2026-09-15', hasExecutionConfirmation: false })
    expect(allPassed(stillWithinWindow)).toBe(false) // not past deadline yet
    const pastDeadline = gFailedExecution({ today: '2026-09-16', deadline: '2026-09-15', hasExecutionConfirmation: false })
    expect(allPassed(pastDeadline)).toBe(true)
    const confirmedLate = gFailedExecution({ today: '2026-09-16', deadline: '2026-09-15', hasExecutionConfirmation: true })
    expect(allPassed(confirmedLate)).toBe(false)
  })

  it('g_refunded requires the refund to be issued for the exact amount collected', () => {
    expect(allPassed(gRefunded({ refundIssued: true, refundAmount: dec('500'), collectedAmount: dec('500') }))).toBe(true)
    expect(allPassed(gRefunded({ refundIssued: true, refundAmount: dec('499.99'), collectedAmount: dec('500') }))).toBe(false)
    expect(allPassed(gRefunded({ refundIssued: false, refundAmount: dec('500'), collectedAmount: dec('500') }))).toBe(false)
  })
})
