/* domain/rfq — Mode 2 mechanics (05 §4.5; 20 §4; ADR-12). Pure TS, deterministic, no I/O:
   every function takes a `Clock` so "now" is injected, never read from the ambient clock
   (Invariant 9). Money/rates are `Decimal`. */
import { dec, type Decimal, ZERO } from '@/domain/decimal'
import type { Clock } from '@/lib/clock'
import { addHoursToZ, compareZ, type IsoZ } from '@/domain/lifecycle/time'
import type {
  AcceptQuoteOutcome,
  InstrumentRuleForRfq,
  ListingForQuote,
  ModeStats,
  ModeTriggerResult,
  OpenRfqResult,
  QuoteRecord,
  RevealQuotesResult,
  RfqQuoteCoverageInput,
  RfqRecord,
  RfqRequest,
  SubmitQuoteResult,
  VenueQuoteReferenceDraft,
} from './types'

export * from './types'

/** `quote.valid_until = rfq.deadline_at + 48h` (ADR-12) — binding, counted from reveal
 *  (quotes reveal at/after `deadline_at`, so `deadline_at` is the reveal instant). */
export function quoteValidUntil(rfq: { deadlineAt: IsoZ }): IsoZ {
  return addHoursToZ(rfq.deadlineAt, 48)
}

/** Opens an RFQ against the validated request. No delivery-date field is ever accepted —
 *  Invariant 4 / 20 §10: its mere presence is refused and tripwired, never silently
 *  dropped, regardless of what else is wrong with the request. */
export function openRfq(req: RfqRequest, instrumentRule: InstrumentRuleForRfq, clock: Clock): OpenRfqResult {
  if (req.deliveryDate !== undefined) return { refused: 'future_delivery', logTripwire: true }
  if (instrumentRule.priceMode !== 'rfq') return { refused: 'instrument_not_rfq' }
  if (compareZ(req.deadlineAt, clock.iso()) <= 0) return { refused: 'deadline_not_in_future' }
  if (instrumentRule.minLot && req.units.lt(instrumentRule.minLot)) return { refused: 'below_min_lot' }
  return {
    ok: true,
    rfq: { instrumentKind: req.instrumentKind, units: req.units, createdAt: clock.iso(), deadlineAt: req.deadlineAt, state: 'open' },
  }
}

/** A quote submitted at/after `deadline_at` is refused — the fan-out window is closed
 *  the instant it seals, not "closed enough". */
export function submitQuote(rfq: RfqRecord, listing: ListingForQuote, price: Decimal, clock: Clock): SubmitQuoteResult {
  const now = clock.iso()
  if (compareZ(now, rfq.deadlineAt) >= 0) return { refused: 'deadline_passed' }
  return {
    ok: true,
    quote: { rfqId: rfq.id, listingId: listing.id, sellerId: listing.sellerId, price: dec(price), submittedAt: now, state: 'sealed' },
  }
}

/** Before `deadline_at`: quotes are opaque — only a count, never a price or a seller.
 *  At/after `deadline_at`: every quote reveals with its 48h `validUntil`. Sealed-until-
 *  deadline is the invariant the test suite anchors on. */
export function revealQuotes(rfq: RfqRecord, quotes: readonly QuoteRecord[], clock: Clock): RevealQuotesResult {
  const now = clock.iso()
  if (compareZ(now, rfq.deadlineAt) < 0) return { sealed: true, n: quotes.length }
  const validUntil = quoteValidUntil(rfq)
  return { sealed: false, quotes: quotes.map((q) => ({ id: q.id, sellerId: q.sellerId, price: q.price, validUntil })) }
}

/** Accept a revealed, still-valid quote → the payload the action layer turns into a hold
 *  and a `market.match` row. Refuses before reveal, after the 48h validity window, or on
 *  a cancelled RFQ. */
export function acceptQuote(rfq: RfqRecord, quote: QuoteRecord, units: Decimal, clock: Clock, holdRef: string | null = null): AcceptQuoteOutcome {
  const now = clock.iso()
  if (rfq.state === 'cancelled') return { refused: 'not_open' }
  if (compareZ(now, rfq.deadlineAt) < 0) return { refused: 'not_revealed' }
  if (compareZ(now, quoteValidUntil(rfq)) > 0) return { refused: 'expired' }
  return {
    ok: true,
    matchInstantiation: {
      rfqId: rfq.id,
      listingId: quote.listingId,
      sellerId: quote.sellerId,
      acceptedQuoteId: quote.id,
      price: quote.price,
      units,
      holdRef,
      acceptedAt: now,
    },
  }
}

/** Past-validity, unaccepted quotes become `index.market_reference(basis='venue_quote')`
 *  reference rows (20 §9) — the accepted quote is excluded, it becomes the print instead. */
export function expireQuotes(
  rfq: RfqRecord,
  quotes: readonly QuoteRecord[],
  clock: Clock,
  acceptedQuoteId: string | null = null,
): VenueQuoteReferenceDraft[] {
  const now = clock.iso()
  if (compareZ(now, quoteValidUntil(rfq)) < 0) return []
  return quotes
    .filter((q) => q.id !== acceptedQuoteId)
    .map((q) => ({ basis: 'venue_quote' as const, rfqId: rfq.id, quoteId: q.id, sellerId: q.sellerId, price: q.price, observedAt: now }))
}

const POSTED_MIN_SELLERS = 20
const POSTED_MIN_RFQS_PER_WEEK = 50
const POSTED_MAX_DISPERSION = dec('0.05')
const RFQ_MIN_LISTINGS = 10
const RFQ_MIN_BUYERS = 5
/** [EST] "reversal after a quarter below" (20 §4) has no formula in the corpus; a full
 *  quarter of misses is read as `quartersBelow >= 1`. See `reversalDue`. */
const REVERSAL_QUARTERS = 1

/** Recommend the price_mode implied by current statistics (05 §4.5 CLOB gate; 20 §4).
 *  Upgrades (desk→rfq→posted) apply immediately once their thresholds are met. A
 *  downgrade only fires once `quartersBelow` shows the higher mode's own thresholds have
 *  been missed for a full quarter running — a single off reading does not flip the mode. */
export function modeTrigger(stats: ModeStats): ModeTriggerResult {
  const postedMet = stats.activeSellers >= POSTED_MIN_SELLERS && stats.rfqsPerWeek >= POSTED_MIN_RFQS_PER_WEEK && dec(stats.quoteDispersionPct).lt(POSTED_MAX_DISPERSION)
  const rfqMet = stats.attestedListings >= RFQ_MIN_LISTINGS && stats.activeBuyers >= RFQ_MIN_BUYERS

  if (postedMet) {
    return { recommended: 'posted', reason: `sellers ${stats.activeSellers}≥${POSTED_MIN_SELLERS}, rfqs/wk ${stats.rfqsPerWeek}≥${POSTED_MIN_RFQS_PER_WEEK}, dispersion <5%` }
  }
  if (rfqMet) {
    return { recommended: 'rfq', reason: `listings ${stats.attestedListings}≥${RFQ_MIN_LISTINGS}, buyers ${stats.activeBuyers}≥${RFQ_MIN_BUYERS}` }
  }
  if (stats.quartersBelow >= REVERSAL_QUARTERS) {
    return { recommended: 'desk', reason: `thresholds missed for ${stats.quartersBelow} consecutive quarter(s) — reversal to desk` }
  }
  return { recommended: 'desk', reason: 'thresholds not yet met' }
}

/** Whether a full quarter of missed thresholds has elapsed — the hysteresis the caller
 *  (the `mode_evaluation` job, which owns the quarter-to-quarter history) uses before
 *  actually rewriting `instrument_rule.price_mode`. */
export function reversalDue(quartersBelow: number): boolean {
  return quartersBelow >= REVERSAL_QUARTERS
}

/** Share of RFQs that drew ≥2 quotes from distinct sellers — the "two-sided" coverage
 *  metric (20 §11). Empty input ⇒ 0, not NaN. */
export function twoSidedCoverage(rfqs: readonly RfqQuoteCoverageInput[]): Decimal {
  if (rfqs.length === 0) return ZERO
  const withTwoPlus = rfqs.filter((r) => new Set(r.quotes.map((q) => q.sellerId)).size >= 2).length
  return dec(withTwoPlus).div(rfqs.length)
}
