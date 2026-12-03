/* `/market/browse` — Mode 3 (posted) listings only (20 §4 Mode 3; product.md §1.3).
   Seller identity never appears: KYB tier + attestation label only (20 §2).

   THE NDA IS DECIDED HERE, ON THE SERVER, PER ROW (Wave 0 G2, 24 Sep 2026). A take-or-pay
   listing keeps billing the seller's provider account, and `provider_billing_to_buyer` IS the
   seller's committed rate (the GENERATED column in 0007_market.sql). 20 §2 shows that figure
   only to a buyer whose organisation accepted the confidentiality agreement
   (`market.buyer_nda_acceptance` at the version in force for the reader's account kind —
   NDA_VERSION, or NDA_VERSION_PERSONAL for a personal account, read from `core.tenant` in the
   same statement — the one representation, the predicate of eligibility.ts and match.ts). This read used to hand every row's billing to
   every T1+ reader and leave the hiding to the page, which hid it in a `title` — while it
   printed the all-in, the buyer fee (buyer fee rate × committed rate) and the corridor
   (ceiling = list − billing − fee; floor = seller fee rate × committed − the exit), and each
   of those gives the billing back. So:

     · the reader's own NDA is read IN THE SAME STATEMENT (never a flag a caller passes);
     · a row bills the buyer when its billing is above zero (`billsBuyer`);
     · a billing row is REDACTED for a reader without the agreement (`ndaRedacted`) — unless
       it is the reader's own organisation's listing, whose billing it already holds: the
       billing, the all-in, the buyer fee, the corridor ceiling and floor leave the database
       as null, and the fee maths is never run on them;
     · the committed rate is not in the row for anyone (no screen reads it, and for a billing
       row it is the billing);
     · per ROW, not per reader: a prepaid row bills nothing, a buyer without the agreement can
       lift it, so its total stays (decision D4 in the Wave 0 map is the residual).

   ONE CURRENCY ON THE SHEET (SECURITY-R2 SEC2-011; SEC-010's residual). The sheet prints the
   billing, the buyer fee and the all-in under the SETTLEMENT currency, but the committed rate —
   and so the billing, which IS it for take-or-pay — is held in the commitment's own currency. A
   TRY-book offer over a USD commitment printed "$100" as "TRY 100.00". So the committed rate and
   the billing are converted into the settlement currency with the dated FX row the match itself
   uses (`fxForListing` + `convertAmount`, core/match.ts), before any fee maths — the all-in the
   buyer reads is the one `createMatch` will record. With no such FX row the three figures are
   null (an em dash), never a mixed-currency number. A same-currency row is untouched: its
   strings are the database's, byte for byte. */
import { dec, type Decimal } from '@/domain/decimal'
import { feeAssignment } from '@/domain/fees'
import { effectiveAllIn } from '@/domain/corridor'
import type { AttestationStrength, KybTier, PriceMode } from '@/domain/enums'
import { convertAmount, type FxRateRow } from '@/domain/fx'
import { NDA_VERSION, NDA_VERSION_PERSONAL } from '@/lib/actions/market-buyer/constants'
import { corridorBasisOf } from '@/lib/actions/market-seller/rules'
import { fxForListing } from '@/lib/actions/transfers/core/common'
import { TransferRefusal } from '@/lib/actions/transfers/state'
import { clock } from '@/lib/clock'
import { raw, rows, toIso, type Tx } from './sql'

export type BrowseRow = {
  id: string
  instrument: string
  provider: string
  region: string | null
  dataClass: string | null
  unit: string
  /** The mode the listing was listed under — what `bidLift` refuses on, which can differ from
   *  the rule's current mode (a flip to `posted` makes nothing liftable until a relist). */
  priceModeAtListing: PriceMode
  unitsAvailable: string
  minLot: string | null
  divisible: boolean
  remainingTermDays: number | null
  expiresOn: string | null
  transferBy: string | null
  ask: string | null
  askCurrency: string | null
  settlementCurrency: string
  /** The provider keeps billing whoever holds the units (take-or-pay): billing above zero. */
  billsBuyer: boolean
  /** `billsBuyer`, the reader's organisation has not accepted the agreement, and the listing
   *  is not its own: the five figures below that give the billing away are null. */
  ndaRedacted: boolean
  /** In the settlement currency. Null when `ndaRedacted`, or when the commitment's currency
   *  needs a dated FX row that does not exist (SEC2-011). */
  providerBillingToBuyer: string | null
  economicStructure: string
  /** Null when `ndaRedacted` (the ceiling is list − billing − fee). */
  corridorCeiling: string | null
  /** Null when `ndaRedacted` (the floor carries the seller fee on the committed rate). */
  corridorFloor: string | null
  corridorStatus: 'open' | 'empty' | null
  sellerKybTier: KybTier
  attestationStrength: AttestationStrength | null
  attestationPolledAt: string | null
  buyerGuarantee: boolean
  /** In the settlement currency. Null when `ndaRedacted`, when the listing has no ask, or when
   *  there is no FX row for the conversion (SEC2-011). */
  effectiveAllInPerUnit: string | null
  /** In the settlement currency. Null when `ndaRedacted` (buyer fee rate × committed rate), or
   *  with no FX row for the conversion (SEC2-011). */
  buyerFeePerUnit: string | null
  observedAt: string
}

/** Who is reading the book. The tenant comes from the session, never from the URL. */
export type BrowseReader = {
  tenantId: string
  /** Keep the offers whose settlement book this reader could never buy (a TR reader on a TR
   *  seller's USD cross-border offer: `createMatch` refuses `book_mismatch`). Off by default:
   *  the reader sees only offers it can trade, plus its own. The seller's "cheapest offer now"
   *  turns it on — it asks what buyers in general can take, not what this reader can. */
  anyBook?: boolean
}

async function withFee(row: {
  ask: string | null
  committed_rate: string
  provider_billing_to_buyer: string
  units_available: string
  buyer_guarantee: boolean
}): Promise<{ buyerFeePerUnit: string; effectiveAllInPerUnit: string | null }> {
  const assessment = feeAssignment({
    priceMode: 'posted',
    marketForm: 'assignment',
    integrationDepth: 'consented',
    units: row.units_available,
    committedRate: row.committed_rate,
    buyerGuarantee: row.buyer_guarantee,
    waiverCount: 99, // buyer-side display never zeroes the seller fee by a waiver count it doesn't track; only buyerFee is read
  })
  const units = dec(row.units_available)
  const buyerFeePerUnit = units.isZero() ? dec(0) : assessment.buyerFee.div(units)
  const effectiveAllInPerUnit = row.ask ? effectiveAllIn(row.ask, row.provider_billing_to_buyer, buyerFeePerUnit) : null
  // Exact decimal string, unrounded: precision is the rendering column's property
  // (fmt-v0's `decimals` prop on <Money>), not the query's — see lint:fmt's `.toFixed(` ban.
  return { buyerFeePerUnit: buyerFeePerUnit.toString(), effectiveAllInPerUnit: effectiveAllInPerUnit?.toString() ?? null }
}

type SettlementFigures = { committedRate: string; billing: string }

/** SEC2-011: the committed rate and the billing in the SETTLEMENT currency, with the dated FX
 *  row the match converts with (core/match.ts: the corridor basis's row, else the listing's
 *  USD reference, else the latest on or before today). Same currency: the database's strings,
 *  unchanged. Null when a conversion is needed and no such row exists. */
async function inSettlementCurrency(
  tx: Tx,
  r: { committed_rate: string; provider_billing_to_buyer: string; committed_rate_currency: string; settlement_currency: string; corridor_reference_basis: string | null; usd_ref_fx_rate_id: string | null },
): Promise<SettlementFigures | null> {
  const from = r.committed_rate_currency.trim()
  const to = r.settlement_currency.trim()
  if (from === to) return { committedRate: r.committed_rate, billing: r.provider_billing_to_buyer }
  let fx: FxRateRow | null
  try {
    fx = await fxForListing(
      tx,
      {
        committed_rate_currency: from,
        settlement_currency: to,
        corridor_basis_fx_id: corridorBasisOf(r.corridor_reference_basis)?.fx?.id ?? null,
        usd_ref_fx_rate_id: r.usd_ref_fx_rate_id,
      },
      clock().today(),
    )
  } catch (e) {
    if (e instanceof TransferRefusal && e.code === 'fx_rate_missing') return null
    throw e
  }
  if (!fx) return null
  const convert = (v: string): Decimal => convertAmount(v, from, to, fx)
  return { committedRate: convert(r.committed_rate).toString(), billing: convert(r.provider_billing_to_buyer).toString() }
}

/** Every Mode 3 (posted), still-open listing — market-wide, not tenant-scoped (every
 *  eligible buyer sees the same book), redacted for THIS reader (see the header), and without the
 *  offers whose book this reader can never trade (the rule `createMatch` refuses
 *  `book_mismatch` on: `bookForParties`, from both residencies) unless they are its own. */
export async function listBrowse(tx: Tx, observedAt: string, reader: BrowseReader): Promise<BrowseRow[]> {
  const raws = await rows<{
    id: string
    instrument: string
    provider: string
    region: string | null
    data_class: string | null
    unit: string
    price_mode_at_listing: PriceMode
    units_available: string
    min_lot: string | null
    divisible: boolean
    remaining_term_days: number | null
    expires_on: string | null
    transfer_by: string | null
    ask: string | null
    ask_currency: string | null
    settlement_currency: string
    bills_buyer: boolean
    nda_redacted: boolean
    /** Read only for the fee maths; null when redacted, never returned. */
    committed_rate: string | null
    /** Read only for the conversion (SEC2-011); never returned. */
    committed_rate_currency: string
    corridor_reference_basis: string | null
    usd_ref_fx_rate_id: string | null
    provider_billing_to_buyer: string | null
    economic_structure: string
    corridor_ceiling: string | null
    corridor_floor: string | null
    corridor_status: 'open' | 'empty' | null
    seller_kyb_tier: KybTier
    attestation_strength: AttestationStrength | null
    attestation_polled_at: Date | string | null
    buyer_guarantee: boolean
  }>(
    tx,
    raw`select l.id::text, ir.instrument::text as instrument, ir.provider::text as provider,
               ir.region, ir.data_class, l.unit, l.price_mode_at_listing::text as price_mode_at_listing,
               l.units_available::text as units_available,
               l.min_lot::text as min_lot, l.divisible, l.remaining_term_days,
               l.expires_on::text as expires_on, l.transfer_by::text as transfer_by,
               l.ask::text as ask, l.ask_currency, l.settlement_currency,
               x.bills_buyer, x.nda_redacted,
               case when x.nda_redacted then null else l.committed_rate::text end as committed_rate,
               l.committed_rate_currency, l.corridor_reference_basis, l.usd_ref_fx_rate_id::text as usd_ref_fx_rate_id,
               case when x.nda_redacted then null else l.provider_billing_to_buyer::text end as provider_billing_to_buyer,
               l.economic_structure::text as economic_structure,
               case when x.nda_redacted then null else l.corridor_ceiling::text end as corridor_ceiling,
               case when x.nda_redacted then null else l.corridor_floor::text end as corridor_floor,
               l.corridor_status::text as corridor_status,
               l.seller_kyb_tier::text as seller_kyb_tier,
               l.attestation_strength::text as attestation_strength, l.attestation_polled_at,
               ir.buyer_guarantee
          from market.listing l
          join market.instrument_rule ir on ir.id = l.instrument_rule_id
          cross join lateral (
            select l.provider_billing_to_buyer > 0 as bills_buyer,
                   l.provider_billing_to_buyer > 0
                     and l.tenant_id is distinct from ${reader.tenantId}::uuid
                     and not exists (select 1 from market.buyer_nda_acceptance n
                                      where n.tenant_id = ${reader.tenantId}::uuid
                                        and n.version = (select case when rt.account_kind::text = 'personal' then ${NDA_VERSION_PERSONAL} else ${NDA_VERSION} end
                                                           from core.tenant rt where rt.id = ${reader.tenantId}::uuid)) as nda_redacted
          ) x
         where l.state = 'listed' and ir.price_mode = 'posted' and l.units_available > 0
           and (${reader.anyBook === true}::boolean
                or l.tenant_id = ${reader.tenantId}::uuid
                or case when upper(btrim((select st.tax_residency from core.tenant st where st.id = l.tenant_id))) = 'TR'
                         and upper(btrim((select bt.tax_residency from core.tenant bt where bt.id = ${reader.tenantId}::uuid))) = 'TR'
                        then 'TRY' else 'USD' end = btrim(l.settlement_currency))
         order by l.listed_at desc nulls last, l.intake_at desc`,
  )

  const out: BrowseRow[] = []
  for (const r of raws) {
    // A redacted row never reaches the fee maths: its inputs did not leave the database.
    // SEC2-011: nor does a row whose committed rate cannot be put in the settlement currency.
    const money =
      r.nda_redacted || r.committed_rate === null || r.provider_billing_to_buyer === null
        ? null
        : await inSettlementCurrency(tx, {
            committed_rate: r.committed_rate,
            provider_billing_to_buyer: r.provider_billing_to_buyer,
            committed_rate_currency: r.committed_rate_currency,
            settlement_currency: r.settlement_currency,
            corridor_reference_basis: r.corridor_reference_basis,
            usd_ref_fx_rate_id: r.usd_ref_fx_rate_id,
          })
    const fee =
      money === null
        ? { buyerFeePerUnit: null, effectiveAllInPerUnit: null }
        : await withFee({ ask: r.ask, committed_rate: money.committedRate, provider_billing_to_buyer: money.billing, units_available: r.units_available, buyer_guarantee: r.buyer_guarantee })
    out.push({
      id: r.id,
      instrument: r.instrument,
      provider: r.provider,
      region: r.region,
      dataClass: r.data_class,
      unit: r.unit,
      priceModeAtListing: r.price_mode_at_listing,
      unitsAvailable: r.units_available,
      minLot: r.min_lot,
      divisible: r.divisible,
      remainingTermDays: r.remaining_term_days,
      expiresOn: r.expires_on,
      transferBy: r.transfer_by,
      ask: r.ask,
      askCurrency: r.ask_currency,
      settlementCurrency: r.settlement_currency,
      billsBuyer: r.bills_buyer,
      ndaRedacted: r.nda_redacted,
      providerBillingToBuyer: money?.billing ?? null,
      economicStructure: r.economic_structure,
      corridorCeiling: r.corridor_ceiling,
      corridorFloor: r.corridor_floor,
      corridorStatus: r.corridor_status,
      sellerKybTier: r.seller_kyb_tier,
      attestationStrength: r.attestation_strength,
      attestationPolledAt: toIso(r.attestation_polled_at),
      buyerGuarantee: r.buyer_guarantee,
      effectiveAllInPerUnit: fee.effectiveAllInPerUnit,
      buyerFeePerUnit: fee.buyerFeePerUnit,
      observedAt,
    })
  }
  return out
}
