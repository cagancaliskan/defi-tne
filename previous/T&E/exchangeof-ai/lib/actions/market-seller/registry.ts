/* C-market-seller's action register: every Server Action in this package, the permission it
   asserts and the `audit_event.action` it writes (COMMON.md §9). P6's perimeter sweep walks
   the generated `lib/actions/registry.ts` and checks each module against a row here.

   Transitions are not listed as this package's audit actions: they are written by P5-E's
   `transition()` as `listing.transition.<to>` / `slice.transition.<to>`. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = {
  name: string
  permission: Permission | null
  auditAction: string
}

export const MARKET_SELLER_ACTIONS: readonly ActionSpec[] = [
  // Sell in one screen (Round 3 · Stage 4, plan 3b): the one button. `listing.create` is the
  // guard's verb; the handler also asks `listing.transition.listed`, because it lists the offer.
  { name: 'market-seller/wizard.sellAction', permission: 'listing.create', auditAction: 'listing.sell' },
  { name: 'market-seller/wizard.requestDeliveryStartAction', permission: 'listing.create', auditAction: 'listing.delivery_start.request' },
  // SECURITY-R2 SEC2-038: a draft the seller will not finish frees its units (intake → withdrawn).
  { name: 'market-seller/wizard.discardDraftAction', permission: 'listing.withdraw', auditAction: 'market.listing.discard' },
  { name: 'market-seller/listing.withdrawListingAction', permission: 'listing.withdraw', auditAction: 'listing.withdraw' },
  { name: 'market-seller/listing.updateAskAction', permission: 'listing.create', auditAction: 'listing.ask.update' },
  { name: 'market-seller/quotes.submitQuoteAction', permission: 'quote.submit', auditAction: 'quote.submit' },
  { name: 'market-seller/signatures.countersignAction', permission: 'signature.sign', auditAction: 'signature.sign' },
]

/* THE CHECKS the platform runs behind "Put it on offer" keep the audit rows they always wrote
   (W2 R19's screen 2), each with `{ via: 'listing.sell' }`, in this order and only for the steps
   still incomplete. Documentation and the one list the tests pin — never a registry row (no
   `name`). */
export const CHECK_AUDIT = {
  receipt: 'attestation.probe_receipt',
  attestation: 'attestation.poll',
  corridor: 'spread.compute',
  screen: 'screen.run',
  precheck: 'listing.wizard.precheck',
} as const

/* SELL IN ONE SCREEN: `sellAction` runs the same sub-steps, each writing its own audit row with
   `{ via: 'listing.sell' }`, in this order and only for the steps still incomplete — the
   committed rate (on the commitment, only when it has none), the draft, the declaration, the
   checks of CHECK_AUDIT, the low-price statement (amber, second press), the precheck after it,
   and the signed offer — then its own `listing.sell`. Documentation and the list the tests pin —
   never a registry row. */
export const SELL_AUDIT = {
  committedRate: 'register.commitment.save',
  draft: 'listing.create',
  declaration: 'listing.provenance.declare',
  ...CHECK_AUDIT,
  statement: 'screen.distress_attestation',
  offer: 'listing.schedule.sign',
} as const
