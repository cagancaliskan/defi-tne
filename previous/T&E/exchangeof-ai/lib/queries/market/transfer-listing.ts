/* listingPanels — which of the seller's listing panels the transfer sheet draws, and from
   what (v4.3, 23 Sep 2026).

   The transfer sheet absorbed the seller's listing record (/market/listings/[id], retired in
   v4.2 wave 2). Three things that record showed had not come across: the corridor, the book
   and the stored screen basis of a red rejection. The book is a plain field; the other two
   are decisions over the listing row, and this module is those decisions — pure, so the
   conditions the retired page wrote inline are pinned by tests/unit/queries/market/
   transfer-listing.test.ts rather than re-typed into a JSX ternary.

   THE SEAT IS THE CALLER'S. The input is a `ListingDetail`, which the sheet reads only under
   the seller's own tenant session (`asSeller` → `listingDetail`, RLS on `market.listing`:
   the seller's tenant_id only). A buyer never holds that row, so a buyer is never shown
   either panel — this module cannot widen who sees what, because it never reads.

   THE CONDITIONS ARE THE RETIRED RECORD'S, not new ones:
     · corridor `empty` — the listing was REJECTED for `corridor_empty` and the basis it was
       computed on is readable: the REF (the gap, and what would have to move), in place of
       the bare refusal (<CorridorEmpty>);
     · corridor `open`  — otherwise, a readable basis with a compute stamp and the stored
       status `open`: the corridor as computed at listing, in the listing's settlement
       currency with the USD reference beside a TRY figure (<CorridorPreview>);
     · screen basis     — the listing was REJECTED for `stolen_inventory_red` and the screen's
       basis is stored: printed as the record printed it, `JSON.stringify(basis, null, 2)`.
   A basis that does not parse (`corridorBasisOf` → null) is a basis the sheet does not have:
   no corridor panel at all, never a panel drawn from a guess (CLAUDE.md rule 2).

   No database import at runtime — `ListingDetail` is a type — so the unit test loads this
   file without a connection string. */
import { corridorBasisOf, type CorridorBasis } from '@/lib/actions/market-seller/rules'
import type { ListingDetail } from '@/lib/queries/market-seller/listings'

export type ListingPanelsInput = Pick<
  ListingDetail,
  'state' | 'exitReason' | 'corridorStatus' | 'corridorReferenceBasis' | 'corridorComputedAt' | 'screenBasis'
>

export type ListingCorridor = {
  /** `open` → <CorridorPreview>; `empty` → <CorridorEmpty>, which carries its own refusal. */
  status: 'open' | 'empty'
  basis: CorridorBasis
  /** When the corridor was computed — the observation time of every corridor figure. */
  computedAt: string
}

export type ListingPanels = {
  corridor: ListingCorridor | null
  /** The stored screen basis as printed text, or null when there is nothing to print. */
  screenBasis: string | null
}

export function listingPanels(l: ListingPanelsInput): ListingPanels {
  const rejectedFor = l.state === 'rejected' ? l.exitReason : null
  const basis = corridorBasisOf(l.corridorReferenceBasis)

  let corridor: ListingCorridor | null = null
  if (basis && l.corridorComputedAt) {
    if (rejectedFor === 'corridor_empty') corridor = { status: 'empty', basis, computedAt: l.corridorComputedAt }
    else if (l.corridorStatus === 'open') corridor = { status: 'open', basis, computedAt: l.corridorComputedAt }
  }

  const screenBasis = rejectedFor === 'stolen_inventory_red' && l.screenBasis ? JSON.stringify(l.screenBasis, null, 2) : null

  return { corridor, screenBasis }
}
