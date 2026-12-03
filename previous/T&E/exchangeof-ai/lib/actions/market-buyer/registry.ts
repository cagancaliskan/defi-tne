/* Market-buyer's action register — the permission each action asserts and the
   `audit_event.action` it writes. Read the header of `lib/actions/auth/registry.ts`
   (P2) for what the perimeter sweep (P6) does with this. */
import type { Permission } from '@/lib/auth/roles'
import type { ActionSpec } from '@/lib/actions/auth/registry'

export type { ActionSpec }

export const MARKET_BUYER_ACTIONS: readonly ActionSpec[] = [
  // Round 4 · Part 3 (lane L3b): `addPaymentMethod` (the typed card) is gone — a method is added on the
  // processor's own page (`/go/payment-method`), and its return writes `market_buyer.payment_method.add`
  // and `.verify` with `via: 'hosted'` (lib/payments/method.ts).
  { name: 'market-buyer/payment-method.verifyPaymentMethod', permission: 'payment_method.write', auditAction: 'market_buyer.payment_method.verify' },
  { name: 'market-buyer/payment-method.deactivatePaymentMethod', permission: 'payment_method.write', auditAction: 'market_buyer.payment_method.deactivate' },

  { name: 'market-buyer/nda.acceptNda', permission: 'nda.accept', auditAction: 'market_buyer.nda.accept' },

  { name: 'market-buyer/rfq.createRfq', permission: 'rfq.create', auditAction: 'market_buyer.rfq.create' },
  { name: 'market-buyer/rfq.cancelRfq', permission: 'rfq.cancel', auditAction: 'market_buyer.rfq.cancel' },
  { name: 'market-buyer/rfq.acceptQuote', permission: 'quote.accept', auditAction: 'market_buyer.quote.accept' },
  { name: 'market-buyer/rfq.declineQuote', permission: 'quote.accept', auditAction: 'market_buyer.quote.decline' },

  { name: 'market-buyer/browse.bidLift', permission: 'quote.accept', auditAction: 'market_buyer.browse.bid_lift' },
  // Round 3 · Stage 5: the "Before you buy" sheet's one submit. Its steps write their own rows
  // (onboarding.acknowledgement.sign, market_buyer.nda.accept)
  // with `via: 'market_buyer.buy'`; this row is the submit's outcome.
  { name: 'market-buyer/buy.buyAction', permission: 'quote.accept', auditAction: 'market_buyer.buy' },
] satisfies readonly { name: string; permission: Permission | null; auditAction: string }[]
