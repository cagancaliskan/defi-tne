/* The stolen-inventory screen, at the price that actually trades (SECURITY-R1 SEC-025;
   08 §2.4; ADR-02).

   The wizard screens the seller's asking price once, at intake. The price a trade is made at
   is chosen later — a sealed RFQ quote, the desk's Mode 1 price, a posted ask the seller has
   since moved — and the corridor floor for prepaid inventory (a few per cent of the committed
   rate) sits far below the red line, so a red-band price could trade and print. This screens
   THAT price, with the same rule and the same comparator the listing was screened with:

     · the facts the corridor was computed from (`listing.corridor_reference_basis`), so the
       all-in is the one the wizard computed (price + provider billing + buyer fee);
     · the comparator the listing's screen used: the unflagged index level stored in
       `listing.screen_basis` when the screen was an index screen, the list-rate equivalent
       from the basis otherwise;
     · red is refused (`quote_price_red`); amber trades only on a listing whose amber hold was
       reviewed and approved with a signed distress statement (the `g_listed` rule), and is
       refused `amber_review_pending` otherwise.

   A listing with no stored basis was not made by the wizard (a seed or a fixture writes the
   corridor directly and computed none — db/seed/transfers.ts says why it stores NULL); there
   are no facts to screen against, so it answers `unscreened` and the caller trades on the
   listing's own intake screen. Every listing a seller creates carries a basis. */
import { dec, type DecimalLike } from '@/domain/decimal'
import type { ScreenComparator } from '@/domain/screen'
import { corridorBasisOf, screenFor } from '@/lib/actions/market-seller/rules'
import { one, raw, type Tx } from '@/lib/queries/transfers/sql'
import { TransferRefusal } from '../state'

export interface ScreenableListing {
  id: string
  corridor_reference_basis: string | null
  screen_comparator_kind: string | null
  screen_basis: unknown
}

export interface PriceScreen {
  band: 'green' | 'amber' | 'red' | 'unscreened'
  /** The ratio to the comparator, four places — never shown to a buyer. */
  ratio: string | null
  reasonCode: string | null
  /** Which comparator the band was read against; null when unscreened. */
  comparatorKind?: 'index' | 'list_rate_equivalent' | null
  comparatorRef?: string | null
}

function screenBasisOf(v: unknown): Record<string, unknown> | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') {
    try {
      const parsed: unknown = JSON.parse(v)
      return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
  return typeof v === 'object' ? (v as Record<string, unknown>) : null
}

const positive = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^-?\d+(\.\d+)?$/.test(v.trim())) return false
  return dec(v).gt(0)
}

/** The band this price would screen at on this listing. Pure over the listing row. */
export function screenListingPrice(l: ScreenableListing, price: DecimalLike): PriceScreen {
  const basis = corridorBasisOf(l.corridor_reference_basis)
  if (!basis) return { band: 'unscreened', ratio: null, reasonCode: null }
  const stored = screenBasisOf(l.screen_basis)
  let comparator: ScreenComparator | null = null
  if (l.screen_comparator_kind === 'index' && stored && positive(stored.comparatorValue)) {
    comparator = {
      kind: 'index',
      value: stored.comparatorValue,
      ref: typeof stored.comparatorRef === 'string' ? stored.comparatorRef : '',
      observedAt: typeof stored.observedAt === 'string' ? stored.observedAt : basis.observed_at,
    }
  } else if (positive(basis.facts.listRate)) {
    comparator = {
      kind: 'list_rate_equivalent',
      value: basis.facts.listRate,
      ref: basis.instrument_list_rate_id,
      observedAt: basis.observed_at,
      derived: basis.derived,
    }
  }
  if (!comparator) return { band: 'unscreened', ratio: null, reasonCode: null }
  const s = screenFor(price, basis.facts, comparator)
  return { band: s.band, ratio: s.ratio.toDP(4).toString(), reasonCode: s.reasonCode ?? null, comparatorKind: comparator.kind, comparatorRef: comparator.ref || null }
}

/** One price screen as a `compliance.screen_attempt` row (0906; SEC-025). */
export interface ScreenAttempt {
  /** The SELLER whose price was screened — the ladder counts per seller. */
  tenantId: string
  surface: 'quote' | 'desk_mode1'
  listingId: string
  quoteId: string | null
  screen: PriceScreen
  price: DecimalLike
  currency: string
  attemptedBy: string | null
}

/** `numeric(8,4)`: a ratio beyond ±9999.9999 is stored at the bound (the wizard's clamp). */
const RATIO_BOUND = dec('9999.9999')

/**
 * Append one attempt to `compliance.screen_attempt` — every screen of a price the SELLER or
 * the desk set (a submitted quote, the desk's Mode 1 price), red ones included, so the
 * 08 §2.4 ladder counts attempts rather than current bands (SEC-025, 0906). The ladder itself
 * is 0910's trigger on this insert (SEC2-008): a red `quote` counts with the seller's listing
 * reds; a red `desk_mode1` is the desk's price, so it pages compliance and does not count. A
 * buyer's lift or acceptance re-screens a price its seller set and is not written: a buyer must
 * not be able to push a seller up the ladder by trying. Unscreened prices (a listing with no
 * basis) have no band and write nothing. `tx` is a staff-shaped transaction: app_staff alone
 * inserts.
 */
export async function recordScreenAttempt(tx: Tx, a: ScreenAttempt): Promise<void> {
  if (a.screen.band === 'unscreened') return
  const ratio = a.screen.ratio === null ? null : dec(a.screen.ratio)
  const bounded = ratio === null ? null : ratio.gt(RATIO_BOUND) ? RATIO_BOUND : ratio.lt(RATIO_BOUND.neg()) ? RATIO_BOUND.neg() : ratio
  const basis = { reason_code: a.screen.reasonCode, comparator_ref: a.screen.comparatorRef ?? null, ratio: a.screen.ratio }
  await tx.execute(
    raw`insert into compliance.screen_attempt (tenant_id, surface, listing_id, quote_id, band, ratio, price_per_unit, currency,
                                               comparator_kind, screen_basis, attempted_by)
        values (${a.tenantId}::uuid, ${a.surface}, ${a.listingId}::uuid, ${a.quoteId}::uuid, ${a.screen.band}::market.screen_band,
                ${bounded === null ? null : bounded.toDP(4).toString()}::numeric, ${dec(a.price).toDP(10).toString()}::numeric,
                ${a.currency.trim()}, ${a.screen.comparatorKind ?? null}::market.comparator_kind, ${JSON.stringify(basis)}::jsonb,
                ${a.attemptedBy}::uuid)`,
  )
}

/** Screen inside the caller's transaction and refuse what may not trade. */
export async function requireTradablePrice(tx: Tx, l: ScreenableListing, price: DecimalLike): Promise<PriceScreen> {
  const s = screenListingPrice(l, price)
  if (s.band === 'red') throw new TransferRefusal('quote_price_red', s.reasonCode ?? 'red')
  if (s.band === 'amber') {
    const cleared = await one<{ ok: boolean }>(
      tx,
      raw`select exists (select 1 from compliance.screen_review r where r.listing_id = ${l.id}::uuid and r.outcome = 'approved')
             and exists (select 1 from compliance.distress_attestation d where d.listing_id = ${l.id}::uuid) as ok`,
    )
    if (!cleared?.ok) throw new TransferRefusal('amber_review_pending', 'the price is in the amber band and the listing carries no reviewed hold')
  }
  return s
}
