/* The Transfers action register (COMMON.md §9): every Server Action this package exposes,
   the permission verb it asserts (the first of the verbs the operation accepts; the
   relationship to the slice is asserted inside the operation, `./actor.ts`), and the
   `audit_event.action` it writes. P6's perimeter sweep walks this against the generated
   `lib/actions/registry.ts`. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = {
  name: string
  permission: Permission
  /** Other verbs that also open the door (a buyer accepting, a provider signing, …). */
  alsoPermits?: readonly Permission[]
  auditAction: string
}

export const TRANSFERS_ACTIONS: readonly ActionSpec[] = [
  { name: 'transfers/match.acceptQuoteAndMatchAction', permission: 'quote.accept', auditAction: 'match.create' },
  { name: 'transfers/consent.sendConsentRequestAction', permission: 'desk.consent_request.create', alsoPermits: ['slice.transition.consent_requested'], auditAction: 'consent.request' },
  { name: 'transfers/consent.recordProviderResponseAction', permission: 'provider.consent.sign', alsoPermits: ['provider.consent.refuse', 'slice.transition.consented', 'slice.exit.refused'], auditAction: 'consent.receive' },
  { name: 'transfers/consent.retryFundingAction', permission: 'settlement.collect', alsoPermits: ['quote.accept', 'payment_method.write'], auditAction: 'settlement.collect' },
  { name: 'transfers/execution.recordExecutionAction', permission: 'provider.execution.confirm', alsoPermits: ['slice.transition.executed'], auditAction: 'execution.confirm' },
  { name: 'transfers/execution.reportExecutionFailureAction', permission: 'provider.execution.report_failure', alsoPermits: ['slice.exit.failed_execution'], auditAction: 'execution.confirm' },
  { name: 'transfers/settlement.settleAction', permission: 'settlement.payout', alsoPermits: ['slice.transition.settled'], auditAction: 'settlement.payout' },
  { name: 'transfers/settlement.refundAction', permission: 'settlement.refund', alsoPermits: ['slice.exit.refunded'], auditAction: 'settlement.refund' },
  { name: 'transfers/evidence.signSettledPriceAction', permission: 'signature.sign', alsoPermits: ['quote.accept'], auditAction: 'signature.settled_price' },
  { name: 'transfers/evidence.completeEvidencePackAction', permission: 'evidence_pack.write', auditAction: 'evidence.complete' },
  { name: 'transfers/evidence.enterPrintAction', permission: 'slice.transition.printed', auditAction: 'print.enter' },
  { name: 'transfers/exits.withdrawAction', permission: 'listing.withdraw', alsoPermits: ['slice.withdraw', 'desk.match.create'], auditAction: 'slice.transition.withdrawn' },
  { name: 'transfers/exits.expireAction', permission: 'slice.exit.expired', auditAction: 'slice.transition.expired' },
  { name: 'transfers/exits.failExecutionAction', permission: 'slice.exit.failed_execution', alsoPermits: ['provider.execution.report_failure'], auditAction: 'slice.transition.failed_execution' },
  // Founder decision 4 (W2-L8, 0606; DECISIONS-SPEC J20): the buyer's confirmation of a Mode 1
  // price and units — `quote.accept` is the buy authority (no `slice.withdraw`: an owner holds it
  // without being able to buy); the option is the owner's and the admin's.
  { name: 'transfers/buyer-confirmation.confirmBuyerTermsAction', permission: 'quote.accept', auditAction: 'slice.buyer_confirm' },
  { name: 'transfers/buyer-confirmation.declineBuyerTermsAction', permission: 'quote.accept', auditAction: 'slice.buyer_decline' },
  { name: 'transfers/buyer-confirmation.setBuyerConfirmationAction', permission: 'settings.org.write', auditAction: 'settings.buyer_confirmation.set' },
  // Round 4 · Part 2 (#59; W0 stub, L-TRANSFERS fills it): the desk lead re-freezes a settled price
  // whose signed copy is unreadable — a new document naming the one it replaces. The desk-lead-only
  // rule and the step-up are asserted inside the operation.
  { name: 'transfers/refreeze.refreezeSettledPriceAction', permission: 'evidence_pack.write', auditAction: 'transfers.settled_price.refreeze' },
]
