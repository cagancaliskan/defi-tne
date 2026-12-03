/* domain/rfq — Mode 2 (05 §4.5; 20 §4). Pure TS, deterministic, no I/O.

   Sealed quotes, a fixed reveal instant, 48h binding validity FROM reveal (ADR-12), and
   the CLOB-eligibility trigger (05 §4.5, the brief's header numbers). */
import type { Decimal } from '@/domain/decimal'
import type { InstrumentKind, PriceMode, RfqState, QuoteState, ReferenceBasis } from '@/domain/enums'
import type { IsoZ } from '@/domain/lifecycle/time'

export type { IsoZ }

export interface RfqRequest {
  instrumentKind: InstrumentKind
  units: Decimal
  /** When quotes seal / the RFQ closes and reveal becomes possible. */
  deadlineAt: IsoZ
  /** No delivery-date field is accepted anywhere in the system (Invariant 4, 20 §10).
   *  Present ⇒ `market.future_delivery_request_log` + a tripwire; never a plain refusal. */
  deliveryDate?: unknown
}

export interface InstrumentRuleForRfq {
  priceMode: PriceMode
  minLot?: Decimal
}

export interface RfqDraft {
  instrumentKind: InstrumentKind
  units: Decimal
  createdAt: IsoZ
  deadlineAt: IsoZ
  state: RfqState
}

export type OpenRfqResult =
  | { ok: true; rfq: RfqDraft }
  | { refused: 'future_delivery'; logTripwire: true }
  | { refused: 'instrument_not_rfq' }
  | { refused: 'deadline_not_in_future' }
  | { refused: 'below_min_lot' }

export interface RfqRecord {
  id: string
  instrumentKind: InstrumentKind
  deadlineAt: IsoZ
  state: RfqState
}

export interface ListingForQuote {
  id: string
  sellerId: string
}

export interface QuoteDraft {
  rfqId: string
  listingId: string
  sellerId: string
  price: Decimal
  submittedAt: IsoZ
  state: QuoteState // always 'sealed' at submission
}

export type SubmitQuoteResult = { ok: true; quote: QuoteDraft } | { refused: 'deadline_passed' }

export interface QuoteRecord {
  id: string
  rfqId: string
  listingId: string
  sellerId: string
  price: Decimal
  submittedAt: IsoZ
  state: QuoteState
}

/** Sealed opaque view: `n` = count only, never price or seller identity, before reveal. */
export interface SealedQuoteView {
  sealed: true
  n: number
}

export interface RevealedQuote {
  id: string
  sellerId: string
  price: Decimal
  validUntil: IsoZ
}

export type RevealQuotesResult = SealedQuoteView | { sealed: false; quotes: readonly RevealedQuote[] }

export interface AcceptQuoteResult {
  ok: true
  matchInstantiation: {
    rfqId: string
    listingId: string
    sellerId: string
    acceptedQuoteId: string
    price: Decimal
    units: Decimal
    holdRef: string | null
    acceptedAt: IsoZ
  }
}

export type AcceptQuoteOutcome = AcceptQuoteResult | { refused: 'not_revealed' } | { refused: 'expired' } | { refused: 'not_open' }

/** `index.market_reference(basis='venue_quote')` draft for an expired, unaccepted quote. */
export interface VenueQuoteReferenceDraft {
  basis: Extract<ReferenceBasis, 'venue_quote'>
  rfqId: string
  quoteId: string
  sellerId: string
  price: Decimal
  observedAt: IsoZ
}

export interface ModeStats {
  attestedListings: number
  activeBuyers: number
  activeSellers: number
  rfqsPerWeek: number
  /** Dispersion as a ratio, e.g. `0.048` for 4.8% — not a percentage integer. */
  quoteDispersionPct: Decimal
  /** Consecutive quarters the currently-elevated mode's own thresholds were NOT met. */
  quartersBelow: number
}

export interface ModeTriggerResult {
  recommended: PriceMode
  reason: string
}

export interface RfqQuoteCoverageInput {
  rfqId: string
  quotes: readonly { sellerId: string }[]
}
