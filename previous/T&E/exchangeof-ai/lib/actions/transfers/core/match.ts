/* The match. 20 §3 (matched: units reserved), 20 §4 (the three price modes), 20 §5 (the
   price sits inside the corridor), 20 §6 (the fee assessment), 20 §8 A1/A3/A6, 08 §2.1
   (buyer concentration), ADR-01 (Mode 1 is one slice), ADR-04 (buyer eligibility before a
   match), Invariant 10 (UBO overlap ⇒ not a print).

   One transaction, in this order, so a refusal at any step leaves nothing behind:

     1. the listing is `listed`, the seller is not suspended, the buyer is not the seller;
     2. the buyer is eligible (ADR-04): T1+, a verified payment method, the signed
        mirror-intermediation acknowledgement, its own provider account for the instrument
        (19 §2 op. 1), and — where the buyer pays the provider's billing — the NDA;
     3. A1: the attestation is re-polled now, not trusted from the listing;
     4. the buyer's share of this instrument's quarter stays at or under 20% (08 §2.1);
     5. A6: shared UBO hash, shared payout destination or shared corporate domain ⇒
        `ubo_overlap = true`, which makes `match.is_print` false (GENERATED) and routes the
        trade as intra-group;
     6. the slice is inserted at `matched` (units reserved — A3; Mode 1 one slice; the
        listing cap — all backed by `market.assert_slice_capacity`), then the match with
        the corridor snapshot (the corridor CHECK trigger backs 20 §5);
     7. the fee is assessed from the schedule (`domain/fees`), base = units × committed
        rate, never the transfer price; the launch waiver is applied at FINALISATION, not
        here (see `settlement.ts`), so a slice that exits never uses one of the three.

   SECURITY ROUND 1 (24 Sep 2026, SECURITY-R1; 0604), inside the same transaction:
     · SEC-015 a T&E seat never matches a trade for an organisation it also sits in
       (`staff_is_party`);
     · SEC-001 neither party is suspended or under an undisposed sanctions hit
       (`market.party_trading_blocked`, one neutral `party_suspended` for both sides);
     · SEC-030 the book is read from BOTH parties (20 §7): TR↔TR clears in TRY, anything else
       in USD, and a listing whose settlement currency says otherwise is `book_mismatch`;
     · SEC-026 a posted lift trades at the ask read under the listing lock and refuses
       `ask_changed` when it is not the ask the buyer saw (or costs more than `maxTotal`);
     · SEC-027 a quote is locked, re-checked and accepted by one conditional update — and it
       must be a quote for THIS listing, from its seller, on the buyer's own request for the
       listing's instrument rule, in RFQ mode (SEC-067) — `quote_not_acceptable` otherwise;
     · SEC-025 the price that trades is screened (`./screen.ts`): red is refused, and the
       desk's Mode 1 screen is one `compliance.screen_attempt` row (0906), refused or not;
     · SEC-067 a slice is at least the listing's minimum lot unless it takes the remainder,
       and the concentration read is serialised per instrument rule and quarter;
     · SEC-029 the same-group limbs read the registrable domain from the Public Suffix List
       and add a shared member and a buyer funding reference equal to a seller payout one;
     · SEC-010 the committed rate, the provider billing and the buyer fee are put into the
       settlement currency with a dated FX row before the fee and the all-in are computed.

   ROUND 4 · PART 3 (lane L3a; deviations 1 and 4): the money's route is read at the match
   (lib/transfers/processor-route.ts): a USD trade that would pay a Turkish payee is refused
   `payee_processor_unavailable` until iyzico confirms FX settlement (founder F4), and a negative-price trade
   needs the seller's payment method and the buyer's payout account (`payer_payment_method_missing`,
   `payee_account_missing`) — the payer and payee swap before the route is read. The payer's verified method must be
   held by the trade's processor (`payerMethodAt`, the SEAMS lane, item 5): a buyer whose only verified method is at the
   other processor is refused `payment_method_processor_mismatch` here, as the Buy sheet already tells it
   (lib/queries/market-buyer/eligibility.ts), instead of matching and waiting at funding_pending.

   SECURITY ROUND 2 (26 Sep 2026, SECURITY-R2):
     · SEC2-004 a Mode 1 match below the seller's signed floor is `below_seller_floor`, with no
       number in the refusal (0607 backs it on the table);
     · SEC2-008 the desk's Mode 1 screen is still one attempt row, but 0910 does not count a
       desk red on the seller's ladder — the desk chose the price; it pages compliance instead.

   POSTED OFFERS BY DEFAULT (Round 3 · Stage 5, founder 9 Oct 2026; ADR-0015). A Mode 3 match also
   writes the buyer's order (`buyer_order`, ./documents.ts) in this transaction; `liftPostedOffer`
   below is the Buy: the match, then — after the commit — the order's Esign click and the letter
   to the provider with the buyer as its named sender (./consent.ts `askProviderAfterLift`).

   THE BUYER'S CONFIRMATION (DECISIONS-SPEC D4, 25 Sep 2026; W2 C0 hooks, W2-L8 fills them). A
   buyer organisation may choose that the desk asks the provider only after a person who can buy
   for it confirms a Mode 1 match's price and units. Three calls here, Mode 1 only, and nothing
   else in this file knows about it:
     · `buyerConfirmationGate` right after the buyer's eligibility — whether this buyer asked for
       it (and, when it did, that someone can confirm: `buyer_confirmer_missing`);
     · `openBuyerConfirmation` after the fee assessment, in the same transaction, on the match's
       exact terms — a refusal later rolls it back with the slice;
     · `noticeMatched` after the commit — the information mail on the off path, the request to
       confirm on the on path. It never fails the match: the match has happened.
   C0's bodies answer "not required", open nothing and send nothing, so the behaviour is
   today's until W2-L8's merge; W2-L8 edits lib/actions/transfers/core/buyer-confirmation.ts,
   never this file. */
import { dec, ZERO, type Decimal } from '@/domain/decimal'
import { buyerConcentration } from '@/domain/concentration'
import { effectiveAllIn } from '@/domain/corridor'
import { feeAssignment } from '@/domain/fees'
import { bookForParties, convertAmount, invoiceCurrencyForParty } from '@/domain/fx'
import type { PriceMode } from '@/domain/enums'
import { NDA_VERSION, NDA_VERSION_PERSONAL } from '@/lib/actions/market-buyer/constants'
import { corridorBasisOf } from '@/lib/actions/market-seller/rules'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { adapters } from '@/adapters'
import { buyerQuarterOf } from '@/lib/queries/market-buyer/eligibility'
import { signerFor } from '@/lib/queries/market-seller/documents'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { registrableDomain as pslRegistrableDomain } from '@/lib/transfers/public-suffix'
import { IYZICO_FX_SETTLEMENT_CONFIRMED, routeTrade, type RoutedProcessor } from '@/lib/transfers/processor-route'
import { paymentsOnMock } from './processor'
import { buyOrderConsent, signEnvelope } from './signing'
import { repollAttestation } from '../attestation'
import { actorCan, isImpersonated, isJob, systemCtx, type Actor } from '../actor'
import { buyerConfirmationApplies, buyerConfirmationGate, noticeMatched, openBuyerConfirmation, type MatchNotice } from './buyer-confirmation'
import { askProviderAfterLift, type LiftLetterOutcome } from './consent'
import { BUYER_ORDER_DOCUMENT_KIND, recordBuyerOrder } from './documents'
import { operation, refuseImpersonation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { fxForListing, money6, usdReference } from './common'
import { recordScreenAttempt, requireTradablePrice, screenListingPrice, type ScreenAttempt } from './screen'

export interface CreateMatchInput {
  listingId: string
  buyerTenantId: string
  pricePerUnit: string
  priceMode: PriceMode
  /** Modes 2/3 on a divisible listing; Mode 1 always takes the whole listing. */
  units?: string
  quoteId?: string | null
  /** Mode 3: the ask the buyer saw. The lift trades at the ask read under the listing lock
   *  and is refused `ask_changed` when that is not this one (SEC-026). Absent: the
   *  `pricePerUnit` the door read is the expectation. */
  expectedAsk?: string | null
  /** Mode 3: the most the buyer agreed to pay for these units, price × units (SEC-026). */
  maxTotal?: string | null
}

export interface MatchOutcome {
  sliceId: string
  matchId: string
  uboOverlap: boolean
  isPrint: boolean
  [k: string]: string | boolean
}

/** Minimum quarterly volume, in slices, before the 20% buyer cap is applied — it lives with the
 *  rule's arithmetic now (domain/concentration `buyerConcentration`), re-exported here. */
export { BUYER_CAP_MIN_SLICES } from '@/domain/concentration'

interface ListingForMatch {
  id: string
  tenant_id: string
  state: string
  units: string
  units_available: string
  divisible: boolean
  price_mode_at_listing: string
  settlement_currency: string
  committed_rate: string
  provider_billing_to_buyer: string
  corridor_floor: string | null
  corridor_ceiling: string | null
  corridor_status: string | null
  corridor_gap: string | null
  corridor_reference_basis: string | null
  corridor_engine_version: string
  corridor_computed_at: string | Date | null
  instrument_rule_id: string
  instrument: string
  provider: string
  /** provider:instrument:region:data_class — the rule's stable key (fix round). */
  rule_key: string
  integration_depth: string
  buyer_guarantee: boolean
  seller_residency: string
  seller_domain: string | null
  committed_rate_currency: string
  economic_structure: string
  usd_ref_fx_rate_id: string | null
  ask: string | null
  min_lot: string | null
  screen_comparator_kind: string | null
  screen_basis: unknown
  commitment_id: string
  /** The listing's unit (the buyer's confirmation carries it, D4). */
  unit: string
  /** SEC2-004: the lowest price the seller signed for (Mode 1 binds on it). Never returned. */
  seller_floor_price: string | null
}

/** The registrable part of a corporate domain by the Public Suffix List (SEC-029):
 *  `enerji.anadolu.example` → `anadolu.example`, `enerji.anadolu.com.tr` → `anadolu.com.tr`
 *  — never `com.tr`, which the last-two-labels rule made one group of every Turkish company. */
export function registrableDomain(domain: string | null): string | null {
  return pslRegistrableDomain(domain)
}

/** How the SEC-029 funding limb can compare one payment method with one payout account (Round 4 · Part 3, the SEAMS
 *  lane, item 6). Their references are each processor's own object ids — a Stripe `pm_…` against a `ba_…`, an iyzico
 *  card token against an IBAN reference — which never coincide, so equal references prove something only between two
 *  rows recorded BEFORE Part 3 (`processor` NULL on both: the app minted both in one namespace). Between processor-held
 *  rows the comparable fact is the processor's FINGERPRINT of the underlying card or account, when both sides carry one;
 *  no row carries one yet (the processors' fingerprints arrive with the real adapters, stage F), so such a pair is
 *  `skip` — not compared, and the caller notes it with a Sev-3. Pure. */
export function fundingComparison(
  method: { processor: string | null; fingerprint?: string | null },
  payout: { processor: string | null; fingerprint?: string | null },
): 'ref' | 'fingerprint' | 'skip' {
  if (method.processor === null && payout.processor === null) return 'ref'
  if (method.fingerprint && payout.fingerprint) return 'fingerprint'
  return 'skip'
}

export async function uboOverlap(tx: Tx, sellerTenantId: string, buyerTenantId: string): Promise<{ overlap: boolean; basis: string[]; unchecked: string[] }> {
  const basis: string[] = []
  const unchecked: string[] = []
  // The owners' name hashes are compliance's (0907); the desk asks the definer the one question.
  const ubo = await one<{ hit: boolean }>(tx, raw`select compliance.ubo_overlap(${sellerTenantId}::uuid, ${buyerTenantId}::uuid) as hit`)
  if (ubo?.hit) basis.push('ubo_name_hash')
  const bank = await one<{ hit: boolean }>(
    tx,
    raw`select exists (
          select 1 from compliance.trusted_payout_account a join compliance.trusted_payout_account b
            on a.processor_external_account_ref = b.processor_external_account_ref
           where a.tenant_id = ${sellerTenantId}::uuid and b.tenant_id = ${buyerTenantId}::uuid) as hit`,
  )
  if (bank?.hit) basis.push('payout_destination')
  const domains = await rows<{ id: string; corporate_domain: string | null }>(
    tx,
    raw`select id, corporate_domain from core.tenant where id in (${sellerTenantId}::uuid, ${buyerTenantId}::uuid)`,
  )
  const s = registrableDomain(domains.find((d) => d.id === sellerTenantId)?.corporate_domain ?? null)
  const b = registrableDomain(domains.find((d) => d.id === buyerTenantId)?.corporate_domain ?? null)
  if (s && b && s === b) basis.push('corporate_domain')
  // SEC-029: money that goes round in a circle — the buyer pays from a reference the seller is
  // paid to, or the other way — is one group, whatever the names say.
  // SEAMS item 6: the references are compared only where they share a namespace (`fundingComparison`); a pair held by a
  // processor carries no fingerprint yet, so it is counted as not compared and the match notes it (Sev-3).
  const pairs = await rows<{ pm_processor: string | null; pa_processor: string | null; same_ref: boolean }>(
    tx,
    raw`select pm.processor as pm_processor, pa.processor as pa_processor,
               pa.processor_external_account_ref = pm.processor_ref as same_ref
          from market.buyer_payment_method pm join compliance.trusted_payout_account pa
            on (pm.tenant_id = ${buyerTenantId}::uuid and pa.tenant_id = ${sellerTenantId}::uuid)
            or (pm.tenant_id = ${sellerTenantId}::uuid and pa.tenant_id = ${buyerTenantId}::uuid)
         where pm.processor_ref is not null`,
  )
  let fundingHit = false
  let fundingSkipped = false
  for (const p of pairs) {
    const how = fundingComparison({ processor: p.pm_processor }, { processor: p.pa_processor })
    if (how === 'ref' && p.same_ref) fundingHit = true
    if (how === 'skip') fundingSkipped = true
  }
  if (fundingHit) basis.push('funding_payout_ref')
  else if (fundingSkipped) unchecked.push('funding_payout_ref')
  // SEC-029: one person holding a seat on both sides is one group (ADR-09 keeps staff and the
  // index apart the same way).
  const member = await one<{ hit: boolean }>(
    tx,
    raw`select exists (
          select 1 from auth.member a join auth.member b on a.user_id = b.user_id
           where a.organization_id = ${sellerTenantId}::uuid and b.organization_id = ${buyerTenantId}::uuid) as hit`,
  )
  if (member?.hit) basis.push('shared_member')
  return { overlap: basis.length > 0, basis, unchecked }
}

/** ADR-04 eligibility, every condition, so the page can show all that is missing.

    The NDA has ONE representation (wave-3 decision, ADR-04 read with 20 §2): a row in
    `market.buyer_nda_acceptance` for the buyer tenant at the version in force for its account
    kind (`NDA_VERSION`, or `NDA_VERSION_PERSONAL` for a personal account — `ndaVersionFor`). The NDA
    is a buyer-side qualification ("qualified buyers under NDA"), not a per-listing fact, so
    `market.listing.buyer_nda_accepted_at` (0007) is never read or written, and no
    `core.document(kind='buyer_nda')` is consulted — an Esign'd NDA document, when there is
    one, hangs off the acceptance row's `document_id`. Written only by `/market/nda`. */
export async function buyerEligibility(
  tx: Tx,
  buyerTenantId: string,
  listing: Pick<ListingForMatch, 'provider' | 'provider_billing_to_buyer'>,
): Promise<string[]> {
  const b = await one<{
    org_type: string
    kyb_tier: string
    payment_method: boolean
    mirror_ack: boolean
    provider_account: boolean
    nda: boolean
  }>(
    tx,
    raw`select t.org_type::text as org_type, t.kyb_tier::text as kyb_tier,
               exists (select 1 from market.buyer_payment_method pm
                        where pm.tenant_id = t.id and pm.active and pm.verified_at is not null) as payment_method,
               exists (select 1 from core.acknowledgement a
                        where a.tenant_id = t.id and a.kind = 'mirror_intermediation_ban') as mirror_ack,
               exists (select 1 from register.provider_account pa
                        where pa.tenant_id = t.id and pa.provider = ${listing.provider}::register.provider_kind
                          and pa.revoked_at is null) as provider_account,
               exists (select 1 from market.buyer_nda_acceptance n
                        where n.tenant_id = t.id
                          and n.version = case when t.account_kind::text = 'personal' then ${NDA_VERSION_PERSONAL} else ${NDA_VERSION} end) as nda
          from core.tenant t where t.id = ${buyerTenantId}::uuid`,
  )
  if (!b) return ['party_not_customer']
  const missing: string[] = []
  if (b.org_type !== 'customer') missing.push('party_not_customer')
  if (b.kyb_tier === 'T0') missing.push('buyer_tier_required')
  if (!b.payment_method) missing.push('buyer_payment_method_missing')
  if (!b.mirror_ack) missing.push('buyer_acknowledgement_missing')
  if (!b.provider_account) missing.push('buyer_provider_ref_missing')
  if (dec(listing.provider_billing_to_buyer).gt(0) && !b.nda) missing.push('buyer_nda_missing')
  return missing
}

/** Whether `tenantId` holds a payment method the money path can use at `processor` (Round 4 · Part 3, the SEAMS lane,
 *  item 5): `ok` — a verified, active method held by that processor, or one recorded before Part 3 (`processor` NULL,
 *  the mock's to adopt for either route), exactly the method `resolvePayer` (./processor.ts) collects from;
 *  `elsewhere` — verified methods only at the OTHER processor; `none` — no verified method at all. */
export async function payerMethodAt(tx: Tx, tenantId: string, processor: RoutedProcessor): Promise<'ok' | 'elsewhere' | 'none'> {
  const m = await one<{ at: boolean; any: boolean }>(
    tx,
    raw`select exists (select 1 from market.buyer_payment_method pm
                        where pm.tenant_id = ${tenantId}::uuid and pm.active and pm.verified_at is not null
                          and pm.processor_ref is not null and (pm.processor is null or pm.processor = ${processor})) as at,
               exists (select 1 from market.buyer_payment_method pm
                        where pm.tenant_id = ${tenantId}::uuid and pm.active and pm.verified_at is not null) as any`,
  )
  return m?.at ? 'ok' : m?.any ? 'elsewhere' : 'none'
}

/** `2026-09-24` → `2026-Q3`: the calendar quarter the 08 §2.1 buyer share is counted in. */
const QUARTER_OF_MONTH: Record<string, string> = {
  '01': 'Q1', '02': 'Q1', '03': 'Q1', '04': 'Q2', '05': 'Q2', '06': 'Q2',
  '07': 'Q3', '08': 'Q3', '09': 'Q3', '10': 'Q4', '11': 'Q4', '12': 'Q4',
}
export function quarterOf(isoDate: string): string {
  return `${isoDate.slice(0, 4)}-${QUARTER_OF_MONTH[isoDate.slice(5, 7)] ?? 'Q?'}`
}

/** The quote a Mode 2 match accepts, read under a row lock (SEC-027). */
interface LockedQuote {
  id: string
  tenant_id: string
  listing_id: string | null
  units: string
  price_per_unit: string
  currency: string
  state: string
  buyer_tenant_id: string
  instrument_rule_id: string
  /** provider:instrument:region:data_class of the REQUEST's rule. */
  rule_key: string
  rfq_state: string
  revealed: boolean
  still_valid: boolean
}

/** Every reason a quote may not be accepted by this buyer on this listing, or null. */
function quoteBar(q: LockedQuote | null, l: ListingForMatch, buyerTenantId: string, units: Decimal): string | null {
  if (!q) return 'no such quote'
  if (!['sealed', 'revealed'].includes(q.state)) return `quote is ${q.state}`
  if (!q.revealed) return 'not yet revealed'
  if (!q.still_valid) return 'past its 48 hours'
  if (q.rfq_state !== 'open') return `request is ${q.rfq_state}`
  if (q.listing_id !== l.id || q.tenant_id !== l.tenant_id) return 'not a quote on this listing by its seller'
  if (q.buyer_tenant_id !== buyerTenantId) return 'not the buyer’s own request'
  // Fix round (verifier 2 #12): the same rule by its stable key (provider, instrument, region,
  // data class) — a mode change gives the rule a new row id, and a key on the id stranded every
  // offer listed before it.
  if (q.rule_key !== l.rule_key || l.price_mode_at_listing !== 'rfq') return 'the request is for another instrument rule or mode'
  if (q.currency.trim() !== l.settlement_currency.trim()) return 'priced in another currency'
  if (units.gt(dec(q.units))) return `${units.toDP(6).toString()} > ${q.units} quoted units`
  return null
}

export async function createMatch(input: CreateMatchInput, actor: Actor): Promise<TransferState<MatchOutcome>> {
  return operation<MatchOutcome>(
    { action: 'match.create', actor, resource: `listing:${input.listingId}` },
    async ({ setAuditTenant }) => {
      // Who may match: the desk (Mode 1), the buyer itself accepting a quote or lifting an
      // ask (Modes 2/3). A buyer may only buy for its own org, and only at a price the market
      // set: a posted ask (read under the lock below) or a quote it was given — never a
      // number of its own (the latent `createMatchAction` let it name one; SEC-067).
      const deskMatch = actorCan(actor, 'desk.match.create') || actorCan(actor, 'slice.transition.matched')
      const buyerSelf = actorCan(actor, 'quote.accept') && actor.tenantId === input.buyerTenantId
      if (!isJob(actor) && !deskMatch && !buyerSelf) throw new TransferRefusal('permission_denied', 'desk.match.create | quote.accept')
      if (buyerSelf && !deskMatch && input.priceMode === 'desk') {
        throw new TransferRefusal('permission_denied', 'a Mode 1 match is made by the desk (20 §4)')
      }
      if (buyerSelf && !deskMatch && input.priceMode === 'rfq' && !input.quoteId) {
        throw new TransferRefusal('quote_not_acceptable', 'a Mode 2 match accepts a quote (20 §4)')
      }

      // SEC-025 (0906): the desk's Mode 1 price is a price the platform set, so its screen is
      // an attempt on file. It is written with the match when the match commits, and after the
      // rollback when anything refuses it — a red that was refused is still on file, and 0910
      // pages compliance with it (SEC2-008: the seller's ladder does not count a price the desk
      // chose). (A buyer's lift or acceptance re-screens a price its seller set and writes
      // nothing: see `recordScreenAttempt`.)
      const pending: { attempt: ScreenAttempt | null } = { attempt: null }
      // D4: what `noticeMatched` is told once the match has committed (Mode 1 only).
      let notice: MatchNotice | null = null
      // SEAMS item 6: a same-group limb the match could not compare, noted after the commit (Sev-3).
      let unchecked: { sliceId: string; limbs: string[]; seller: string } | null = null
      try {
        const result = await withSession(systemCtx(actor), async (tx) => {
          const l = await one<ListingForMatch>(
            tx,
            raw`select l.id, l.tenant_id, l.state::text as state, l.units::text as units,
                       l.units_available::text as units_available, l.divisible,
                       l.price_mode_at_listing::text as price_mode_at_listing, l.settlement_currency,
                       l.committed_rate::text as committed_rate, l.committed_rate_currency,
                       l.economic_structure::text as economic_structure,
                       l.provider_billing_to_buyer::text as provider_billing_to_buyer,
                       l.corridor_floor::text as corridor_floor, l.corridor_ceiling::text as corridor_ceiling,
                       l.corridor_status::text as corridor_status, l.corridor_gap::text as corridor_gap,
                       l.corridor_reference_basis, l.corridor_engine_version, l.corridor_computed_at,
                       l.usd_ref_fx_rate_id, l.ask::text as ask, l.min_lot::text as min_lot,
                       l.screen_comparator_kind::text as screen_comparator_kind, l.screen_basis,
                       l.seller_floor_price::text as seller_floor_price,
                       l.instrument_rule_id, l.commitment_id, l.unit, r.instrument::text as instrument, r.provider::text as provider,
                       concat_ws(':', r.provider::text, r.instrument::text, r.region, r.data_class) as rule_key,
                       r.integration_depth::text as integration_depth, r.buyer_guarantee,
                       t.tax_residency as seller_residency, t.corporate_domain as seller_domain
                  from market.listing l
                  join market.instrument_rule r on r.id = l.instrument_rule_id
                  join core.tenant t on t.id = l.tenant_id
                 where l.id = ${input.listingId}::uuid
                 for update of l`,
          )
          if (!l) throw new TransferRefusal('row_not_found', `no listing ${input.listingId}`)
          setAuditTenant(l.tenant_id)
          // SEC-067: every reservation against one commitment, whichever of its listings it is
          // made on, is taken one at a time (the same key the listing wizard's cap takes).
          await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${`commitment:${l.commitment_id}`}, 0))`)
          if (l.state !== 'listed') throw new TransferRefusal('listing_not_listed', `the listing is at ${l.state}`)
          if (l.tenant_id === input.buyerTenantId) throw new TransferRefusal('self_match')
          // W2-L1 (F1; ADR-0003 #9 rule 4): one PERSON may not sign for the seller and buy for the
          // buyer of the same transfer — an officer seat or an owner's grant on each side, one
          // SQL answer (0101 core.v_member_authority). The company rule above is the org half.
          const samePerson = await one<{ hit: boolean }>(
            tx,
            raw`select exists (
                  select 1 from core.v_member_authority s
                    join core.v_member_authority b on b.user_id = s.user_id
                   where s.tenant_id = ${l.tenant_id}::uuid and s.authority = 'sign'
                     and b.tenant_id = ${input.buyerTenantId}::uuid and b.authority = 'buy') as hit`,
          )
          if (samePerson?.hit) throw new TransferRefusal('self_match', 'one person can sign for the seller and buy for the buyer')
          if (input.priceMode !== l.price_mode_at_listing) {
            throw new TransferRefusal('state_mismatch', `the listing trades in ${l.price_mode_at_listing}, not ${input.priceMode} (20 §4)`)
          }

          // SEC-015: the desk seat making the match does not also sit in either party.
          if (actor.orgType === 'te_staff' && actor.userId) {
            const seat = await one<{ hit: boolean }>(
              tx,
              raw`select exists (select 1 from auth.member m
                    where m.user_id = ${actor.userId}::uuid
                      and m.organization_id in (${l.tenant_id}::uuid, ${input.buyerTenantId}::uuid)) as hit`,
            )
            if (seat?.hit) throw new TransferRefusal('staff_is_party')
          }

          // SEC-001: a suspended or sanctioned organisation does not trade, on either side. One
          // word for both, so neither party learns which of the two it was.
          const blocked = await one<{ hit: boolean }>(
            tx,
            raw`select market.party_trading_blocked(${l.tenant_id}::uuid) or market.party_trading_blocked(${input.buyerTenantId}::uuid) as hit`,
          )
          if (blocked?.hit) throw new TransferRefusal('party_suspended')

          const missing = await buyerEligibility(tx, input.buyerTenantId, l)
          if (missing.length) throw new TransferRefusal(missing[0], missing.join(', '))

          // D4: does this buyer confirm a Mode 1 price and units before the provider is asked?
          // Desk deals only: on a posted offer pressing Buy IS the confirmation (ADR-0015).
          const bc = buyerConfirmationApplies(input.priceMode) ? await buyerConfirmationGate(tx, { buyerTenantId: input.buyerTenantId, priceMode: input.priceMode }) : { required: false }

          // SEC-030: the book comes from both parties (20 §7).
          const buyer = await one<{ residency: string }>(tx, raw`select tax_residency as residency from core.tenant where id = ${input.buyerTenantId}::uuid`)
          const book = bookForParties(l.seller_residency, buyer?.residency ?? '')
          if (book.currency !== l.settlement_currency.trim()) {
            throw new TransferRefusal('book_mismatch', `${l.seller_residency}–${buyer?.residency ?? '?'} clears in ${book.currency}; the listing settles in ${l.settlement_currency}`)
          }

          // Mode 1: the whole listing, one slice. Modes 2/3 on a divisible listing: the units asked.
          const units = !l.divisible ? dec(l.units) : dec(input.units ?? l.units_available)
          if (units.lte(0)) throw new TransferRefusal('over_reserved', 'no units left to reserve')
          if (units.gt(dec(l.units_available))) throw new TransferRefusal('over_reserved', `${units.toDP(6).toString()} > ${l.units_available}`)
          if (!l.divisible && input.units && !dec(input.units).eq(dec(l.units))) {
            throw new TransferRefusal('mode_one_slice_only', 'an indivisible listing is matched whole')
          }
          // SEC-067: at least the minimum lot, unless the slice takes everything left (the
          // slice_capacity trigger holds the same line).
          if (l.min_lot !== null && units.lt(dec(l.min_lot)) && !units.eq(dec(l.units_available))) {
            throw new TransferRefusal('below_min_lot', `${units.toDP(6).toString()} < ${l.min_lot}`)
          }

          // The price that trades.
          let price: Decimal
          let quote: LockedQuote | null = null
          if (input.priceMode === 'posted') {
            // SEC-026: the ask under the lock, and only if it is the one the buyer saw.
            if (l.ask === null) throw new TransferRefusal('ask_changed', 'the listing carries no ask')
            price = dec(l.ask)
            const expected = input.expectedAsk ?? input.pricePerUnit
            if (!dec(expected).eq(price)) throw new TransferRefusal('ask_changed')
            if (input.maxTotal && price.times(units).gt(dec(input.maxTotal))) throw new TransferRefusal('ask_changed', 'over the agreed total')
          } else if (input.quoteId) {
            // SEC-027 / SEC-067: the quote, locked, and bound to this listing, seller, buyer and rule.
            quote = await one<LockedQuote>(
              tx,
              raw`select q.id, q.tenant_id, q.listing_id, q.units::text as units, q.price_per_unit::text as price_per_unit,
                         q.currency, q.state::text as state, r.tenant_id as buyer_tenant_id, r.instrument_rule_id,
                         (select concat_ws(':', rr.provider::text, rr.instrument::text, rr.region, rr.data_class)
                            from market.instrument_rule rr where rr.id = r.instrument_rule_id) as rule_key,
                         r.state::text as rfq_state, ops.now() >= r.deadline_at as revealed, ops.now() <= q.valid_until as still_valid
                    from market.quote q join market.rfq r on r.id = q.rfq_id
                   where q.id = ${input.quoteId}::uuid
                   for update of q`,
            )
            const bar = quoteBar(quote, l, input.buyerTenantId, units)
            if (bar) throw new TransferRefusal('quote_not_acceptable', bar)
            price = dec((quote as LockedQuote).price_per_unit)
          } else {
            price = dec(input.pricePerUnit)
          }

          if (l.corridor_status !== 'open' || l.corridor_floor === null || l.corridor_ceiling === null) {
            throw new TransferRefusal(l.corridor_status === 'empty' ? 'corridor_empty' : 'corridor_uncomputed')
          }
          if (price.lt(dec(l.corridor_floor)) || price.gt(dec(l.corridor_ceiling))) {
            throw new TransferRefusal('price_outside_corridor', `${price.toString()} ∉ [${l.corridor_floor}, ${l.corridor_ceiling}]`)
          }
          // SEC2-004: a Mode 1 price is never below the lowest price the seller signed for. The
          // desk is told the seller does not accept it — never the floor (ADR-18: the desk's view
          // carries no seller floor). 0607's trigger on market.match is the backstop.
          if (input.priceMode === 'desk' && l.seller_floor_price !== null && price.lt(dec(l.seller_floor_price))) {
            throw new TransferRefusal('below_seller_floor')
          }

          // SEC-025: the price that trades is screened, not only the one the wizard saw.
          if (input.priceMode === 'desk') {
            pending.attempt = {
              tenantId: l.tenant_id,
              surface: 'desk_mode1',
              listingId: l.id,
              quoteId: null,
              screen: screenListingPrice(l, price),
              price,
              currency: l.settlement_currency,
              attemptedBy: actor.userId,
            }
          }
          await requireTradablePrice(tx, l, price)

          // Round 4 · Part 3 (deviations 1 and 4): the money's route, read here so a trade the processors cannot carry
          // is never matched. A negative price is the seller paying to exit (20 §5): the payer and payee swap BEFORE
          // the route is read, and the seller then needs a payment method and the buyer a payout account — refused
          // now, by name, rather than at consent with the units reserved.
          const sign = price.times(units).isNegative() ? -1 : price.isZero() ? 0 : 1
          const route = routeTrade(
            { book: book.book, sellerResidency: l.seller_residency, buyerResidency: buyer?.residency ?? '', transferAmountSign: sign },
            { iyzicoFxSettlement: IYZICO_FX_SETTLEMENT_CONFIRMED || paymentsOnMock() },
          )
          if (!route.ok) throw new TransferRefusal(route.code === 'payee_processor_unavailable' ? 'payee_processor_unavailable' : 'book_mismatch', route.reason)
          // SEAMS item 5: the payer's method must be held by THIS trade's processor (resolvePayer collects from no other),
          // so a method at the other processor is refused here, by name, rather than leaving the slice funding_pending.
          if (route.sides.swapped) {
            const sides = await one<{ account: boolean }>(
              tx,
              raw`select exists (select 1 from compliance.trusted_payout_account pa
                                  where pa.tenant_id = ${input.buyerTenantId}::uuid and pa.active) as account`,
            )
            if ((await payerMethodAt(tx, l.tenant_id, route.processor)) !== 'ok') throw new TransferRefusal('payer_payment_method_missing', 'a negative price is paid by the seller, from its own payment method at this trade’s processor')
            if (!sides?.account) throw new TransferRefusal('payee_account_missing', 'a negative price is paid to the buyer, into its own payout account')
          } else if (sign > 0) {
            const held = await payerMethodAt(tx, input.buyerTenantId, route.processor)
            if (held === 'elsewhere') throw new TransferRefusal('payment_method_processor_mismatch', `the buyer's verified method is not held by ${route.processor}`)
            if (held === 'none') throw new TransferRefusal('buyer_payment_method_missing')
          }

          // A1 — at match, not trusted from the listing.
          const poll = await repollAttestation(tx, l.id)
          if (poll.result !== 'ok') throw new TransferRefusal('attestation_failed', `attestation ${poll.status}`)

          // 08 §2.1 — buyer concentration, per instrument, per calendar quarter. SEC-067: two
          // matches on one instrument in one quarter read and write the share one at a time.
          // Fix round (verifier 2 #12): keyed on the rule's STABLE key — (provider, instrument,
          // region, data_class) — never its row id. SEC-041 made a mode change close the rule row
          // and insert a successor, so a key on the id split a buyer's quarter across two ids and
          // the 20% cap read half the share.
          const today = clock().today()
          await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${`match:concentration:${l.rule_key}:${quarterOf(today)}`}, 0))`)
          // The quarter's read and the rule's arithmetic are the ones the Buy sheet asks before the
          // press (walk loop 3): one SQL read, one pure function; this check stays the guard.
          const quarter = await buyerQuarterOf(tx, { ruleKey: l.rule_key, tenantId: input.buyerTenantId, today })
          const { share, refuses } = buyerConcentration(l.instrument, quarter, units)
          if (refuses) {
            throw new TransferRefusal('buyer_concentration', `share ${share.ratio.toDP(4).toString()} > ${share.cap.toDP(2).toString()}`)
          }

          const overlap = await uboOverlap(tx, l.tenant_id, input.buyerTenantId)
          const uncheckedLimbs = overlap.unchecked

          // SEC-010: the committed rate — and with it the fee base, the provider billing and the
          // buyer fee — in the settlement currency, with the dated FX row that converted it.
          const basisFx = corridorBasisOf(l.corridor_reference_basis)?.fx?.id ?? null
          const fx = await fxForListing(
            tx,
            { committed_rate_currency: l.committed_rate_currency, settlement_currency: l.settlement_currency, corridor_basis_fx_id: basisFx, usd_ref_fx_rate_id: l.usd_ref_fx_rate_id },
            today,
          )
          const committedS = convertAmount(l.committed_rate, l.committed_rate_currency.trim(), l.settlement_currency.trim(), fx)
          const billingS = l.economic_structure === 'prepaid' ? ZERO : committedS

          // The slice — the trigger reserves, caps and enforces Mode 1 again.
          const slice = await one<{ id: string }>(
            tx,
            raw`insert into market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, reserved_at, matched_at)
                values (${l.tenant_id}::uuid, ${input.buyerTenantId}::uuid, ${l.id}::uuid, 'matched',
                        ${money6(units)}::numeric, ops.now(), ops.now())
                returning id`,
          )
          if (!slice) throw new Error('slice insert returned nothing')

          // The fee (20 §6): base = units × committed rate, sign-independent.
          const schedule = await one<{ id: string }>(
            tx,
            raw`select id from market.fee_schedule
                 where code = ${`assignment_${input.priceMode}`} and effective_from <= ops.now()
                   and (effective_to is null or effective_to > ops.now())
                 order by effective_from desc limit 1`,
          )
          if (!schedule) throw new TransferRefusal('guard_unknown', `no fee schedule for assignment_${input.priceMode}`)
          const fees = feeAssignment({
            priceMode: input.priceMode,
            marketForm: 'assignment',
            integrationDepth: l.integration_depth as never,
            units,
            committedRate: committedS,
            buyerGuarantee: l.buyer_guarantee,
            // Waivers are applied at finalisation; assess the scheduled fee here.
            waiverCount: Number.MAX_SAFE_INTEGER,
          })
          const buyerFeePerUnit = units.isZero() ? ZERO : fees.buyerFee.div(units)
          const allIn = effectiveAllIn(price, billingS, buyerFeePerUnit)
          const netPerUnit = units.isZero() ? price : price.minus(fees.sellerFee.div(units))

          const snapshot = {
            floor: l.corridor_floor,
            ceiling: l.corridor_ceiling,
            status: l.corridor_status,
            gap: l.corridor_gap,
            reference_basis: l.corridor_reference_basis,
            engine_version: l.corridor_engine_version,
            computed_at: l.corridor_computed_at ? String(l.corridor_computed_at) : null,
            ubo_basis: overlap.basis,
            fx_rate_id: fx?.id ?? null,
          }
          const match = await one<{ id: string }>(
            tx,
            raw`insert into market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency,
                                          price_mode, quote_id, ubo_overlap_checked_at, ubo_overlap,
                                          effective_all_in_per_unit, net_recovery_per_unit, corridor_snapshot, matched_at)
                values (${l.tenant_id}::uuid, ${input.buyerTenantId}::uuid, ${l.id}::uuid, ${slice.id}::uuid,
                        ${price.toDP(10).toString()}::numeric, ${l.settlement_currency}, ${input.priceMode}::market.price_mode,
                        ${quote?.id ?? null}::uuid, ops.now(), ${overlap.overlap},
                        ${allIn.toDP(10).toString()}::numeric, ${netPerUnit.toDP(10).toString()}::numeric,
                        ${JSON.stringify(snapshot)}::jsonb, ops.now())
                returning id`,
          )
          if (!match) throw new Error('match insert returned nothing')

          const invoiceCurrency = invoiceCurrencyForParty(l.seller_residency)
          const ref = await usdReference(tx, fees.sellerFee, l.settlement_currency, today)
          await rows(
            tx,
            raw`insert into market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id,
                                                   base_face_value, base_currency, base_fx_rate_id, seller_fee, buyer_fee, provider_share,
                                                   invoice_currency, usd_ref, waived, assessed_at, status)
                values (${l.tenant_id}::uuid, ${input.buyerTenantId}::uuid, ${l.id}::uuid, ${slice.id}::uuid, ${schedule.id}::uuid,
                        ${money6(fees.baseFaceValue)}::numeric, ${l.settlement_currency}, ${fx?.id ?? null}::uuid,
                        ${money6(fees.sellerFee)}::numeric, ${money6(fees.buyerFee)}::numeric, 0,
                        ${invoiceCurrency}, ${money6(ref.usdRef)}::numeric, false, ops.now(), 'assessed')`,
          )

          // D4: the confirmation opens on the match's exact terms, inside this transaction.
          const confirmation = bc.required
            ? await openBuyerConfirmation(tx, {
                sliceId: slice.id,
                matchId: match.id,
                buyerTenantId: input.buyerTenantId,
                price,
                currency: l.settlement_currency.trim(),
                units,
                unit: l.unit,
                billingMoves: l.economic_structure !== 'prepaid',
                buyerResidency: buyer?.residency ?? '',
              })
            : null

          if (quote) {
            // 05 §4.5: accepting one quote closes the request; the other quotes stay on file and
            // expire into `venue_quote` through the quote_expiry job. SEC-027: one conditional
            // update — a second accept that got this far finds nothing to accept.
            const accepted = await one<{ rfq_id: string }>(
              tx,
              raw`update market.quote set state = 'accepted'
                   where id = ${quote.id}::uuid and state in ('sealed', 'revealed')
                  returning rfq_id`,
            )
            if (!accepted) throw new TransferRefusal('quote_not_acceptable', 'already answered')
            await rows(tx, raw`update market.rfq set state = 'closed', closed_at = ops.now() where id = ${accepted.rfq_id}::uuid and state = 'open'`)
          }
          if (pending.attempt) {
            await recordScreenAttempt(tx, pending.attempt)
            pending.attempt = null
          }
          // Round 3 · Stage 5 (ADR-0015): a lift leaves the buyer's order — hashed, naming the
          // signed offer it accepts, the price, units, total, currency, buyer and instant — in
          // this transaction, so a committed posted match always has exactly one (./documents.ts).
          const order =
            input.priceMode === 'posted'
              ? await recordBuyerOrder(tx, {
                  sliceId: slice.id,
                  matchId: match.id,
                  listingId: l.id,
                  sellerTenantId: l.tenant_id,
                  buyerTenantId: input.buyerTenantId,
                  buyerUserId: actor.userId,
                  price,
                  units,
                  unit: l.unit,
                  currency: l.settlement_currency,
                })
              : null
          if (input.priceMode === 'desk') {
            notice = {
              sliceId: slice.id,
              matchId: match.id,
              sellerTenantId: l.tenant_id,
              buyerTenantId: input.buyerTenantId,
              priceMode: input.priceMode,
              instrument: l.instrument,
              confirmation,
            }
          }
          if (uncheckedLimbs.length > 0) unchecked = { sliceId: slice.id, limbs: uncheckedLimbs, seller: l.tenant_id }
          return ok<MatchOutcome>('matched', {
            sliceId: slice.id,
            matchId: match.id,
            uboOverlap: overlap.overlap,
            isPrint: !overlap.overlap,
            ...(order ? { buyerOrderId: order.id, buyerOrderSha256: order.sha256 } : {}),
          })
        })
        // After the commit: the notice (D4). It never turns a committed match into an error.
        const told = notice as MatchNotice | null
        if (told) {
          await noticeMatched(told).catch((err: unknown) => log.error('transfers.match.notice_failed', { sliceId: told.sliceId, error: err }))
        }
        const skipped = unchecked as { sliceId: string; limbs: string[]; seller: string } | null
        if (skipped) {
          // One Sev-3 per seller/buyer pair (the alert's id is derived from code, ref and summary): the desk reads which
          // same-group limb was not compared. Never turns a committed match into an error.
          await adapters()
            .then((a) =>
              a.pager.page({
                severity: 'sev3',
                code: 'match.same_group_unchecked',
                summary: `same-group limb not compared (no processor fingerprint): ${skipped.limbs.join(', ')} (SEC-029)`,
                ref: `tenants:${skipped.seller}:${input.buyerTenantId}`,
              }),
            )
            .catch((err: unknown) => log.error('transfers.match.unchecked_page_failed', { sliceId: skipped.sliceId, error: err }))
        }
        return result
      } catch (e) {
        // The transaction rolled back, the attempt with it: write it on its own.
        const a = pending.attempt
        if (a) {
          await withSession(systemCtx(actor), (tx) => recordScreenAttempt(tx, a)).catch((err: unknown) =>
            log.error('transfers.screen_attempt.failed', { listingId: a.listingId, error: err }),
          )
        }
        throw e
      }
    },
  )
}

/** 20 §4 Mode 2: the buyer accepts a revealed quote inside its 48 hours → a match at the
 *  quoted price on the quoting seller's listing. The quote is read here only to find its
 *  listing; `createMatch` locks it, re-checks every condition and accepts it (SEC-027). */
export async function acceptQuoteAndMatch(input: { quoteId: string; units?: string | null }, actor: Actor): Promise<TransferState<MatchOutcome>> {
  // The quote is read below, as the broker, before any operation opens — so an impersonated
  // actor is refused here, before that read, not only by `createMatch`'s operation (./run.ts).
  if (isImpersonated(actor)) return refuseImpersonation<MatchOutcome>({ action: 'quote.accept', actor, resource: `quote:${input.quoteId}` })
  const quote = await withSession(systemCtx(actor), (tx) =>
    one<{
      id: string
      listing_id: string | null
      price_per_unit: string
      units: string
      state: string
      valid_until: string | Date
      buyer_tenant_id: string
      deadline_passed: boolean
      still_valid: boolean
    }>(
      tx,
      raw`select q.id, q.listing_id, q.price_per_unit::text as price_per_unit, q.units::text as units, q.state::text as state,
                 q.valid_until, r.tenant_id as buyer_tenant_id,
                 ops.now() >= r.deadline_at as deadline_passed, ops.now() <= q.valid_until as still_valid
            from market.quote q join market.rfq r on r.id = q.rfq_id
           where q.id = ${input.quoteId}::uuid`,
    ),
  )
  if (!quote || !quote.listing_id || !quote.deadline_passed || !quote.still_valid || !['sealed', 'revealed'].includes(quote.state)) {
    return operation<MatchOutcome>({ action: 'quote.accept', actor, resource: `quote:${input.quoteId}` }, async () => {
      throw new TransferRefusal('quote_not_acceptable', quote ? `${quote.state}; revealed=${quote.deadline_passed}; valid=${quote.still_valid}` : 'no such quote')
    })
  }
  // A partial take of a quote on a divisible listing is the buyer's choice; never more than
  // the seller quoted.
  if (input.units && (dec(input.units).lte(0) || dec(input.units).gt(dec(quote.units)))) {
    return operation<MatchOutcome>({ action: 'quote.accept', actor, resource: `quote:${input.quoteId}` }, async () => {
      throw new TransferRefusal('over_reserved', `${input.units} is not within (0, ${quote.units}] quoted units`)
    })
  }
  return createMatch(
    {
      listingId: quote.listing_id,
      buyerTenantId: quote.buyer_tenant_id,
      pricePerUnit: quote.price_per_unit,
      priceMode: 'rfq',
      units: input.units ?? quote.units,
      quoteId: quote.id,
    },
    actor,
  )
}

/* ── Buy on a posted offer: the lift → letter chain (Round 3 · Stage 5; ADR-0015) ─────── */

export interface LiftInput {
  listingId: string
  buyerTenantId: string
  /** Divisible offers: the units bought; an indivisible offer is bought whole. */
  units?: string
  /** The ask the buyer saw — the lift trades at the ask read under the lock, or not (SEC-026). */
  expectedAsk: string
  /** The most the buyer agreed to pay for these units (SEC-026). */
  maxTotal?: string | null
  /** The language the Buy sheet was read in: the order is signed under the sheet's own sentence in that language
   *  (./signing.ts `buyOrderConsent`). Absent (an older door with no sheet words), the default consent. */
  locale?: 'en' | 'tr'
}

export interface LiftOutcome extends MatchOutcome {
  /** What happened to the provider's letter after the match committed. */
  letter: LiftLetterOutcome
}

/**
 * The buyer presses Buy on a posted offer. In order:
 *   1. `createMatch` in Mode 3 — one transaction: every ADR-04 / SEC check, the slice, the match,
 *      the fee, and the buyer's order document (`buyer_order`, ./documents.ts);
 *   2. after the commit, the order is signed through Esign — a one-party envelope over its sha256,
 *      clicked by the person who bought, as the seller's offer is (never fails the buy);
 *   3. after the commit, the provider is asked (`askProviderAfterLift`, ./consent.ts) with the
 *      buyer as the named sender (never fails the buy).
 * There is no confirmation window: pressing Buy is the confirmation. A refused or failed match
 * returns as it is, and nothing after it runs. Called by the buyer's doors (`bidLift`, and the
 * one-sheet `buyAction` of lane B) with the buyer's own Actor.
 */
export async function liftPostedOffer(input: LiftInput, actor: Actor): Promise<TransferState<LiftOutcome>> {
  const matched = await createMatch(
    {
      listingId: input.listingId,
      buyerTenantId: input.buyerTenantId,
      // The price the buyer agreed to is the ask it was shown — never a door's own read.
      pricePerUnit: dec(input.expectedAsk).toString(),
      priceMode: 'posted',
      units: input.units,
      expectedAsk: input.expectedAsk,
      maxTotal: input.maxTotal ?? null,
    },
    actor,
  )
  if (matched.status !== 'ok' || !matched.data) return matched as TransferState<LiftOutcome>
  const data = matched.data
  const sliceId = data.sliceId

  const orderSha = typeof data.buyerOrderSha256 === 'string' ? data.buyerOrderSha256 : null
  if (orderSha && actor.userId) {
    await signBuyerOrder(sliceId, orderSha, actor, input.locale).catch((err: unknown) =>
      log.error('transfers.lift.buyer_order_sign_failed', { sliceId, error: err }),
    )
  }

  const letter = await askProviderAfterLift(sliceId, actor)
  return ok<LiftOutcome>(matched.code, { ...data, letter: letter.outcome }, matched.ref)
}

/** The buyer's click on its own order: a one-party envelope over the order's sha256 (Esign's
 *  envelope is deterministic in the document and the signers, so a replayed Buy files nothing
 *  twice; a second click on a signed envelope is the same signature). */
async function signBuyerOrder(sliceId: string, sha256: string, actor: Actor, locale?: 'en' | 'tr'): Promise<void> {
  const userId = actor.userId
  if (!userId) return
  const me = await withSession(systemCtx(actor), (tx) =>
    one<{ name: string | null; email: string }>(tx, raw`select name, auth.email_for_mail(id) as email from auth."user" where id = ${userId}::uuid`),
  )
  if (!me) return
  const a = await adapters()
  const signer = signerFor({ userId, name: me.name ?? '', email: me.email }, 'signer')
  const { envelopeId } = await a.esign.createEnvelope({ title: `${BUYER_ORDER_DOCUMENT_KIND} · ${sliceId}`, sha256, signers: [signer] })
  const status = await a.esign.status(envelopeId)
  if (status.signatures.some((g) => g.userId === userId && g.role === 'signer')) return
  // The order's own sha256 and the words beside the Buy button, in the sheet's language (SEAMS item 1).
  await signEnvelope(envelopeId, actor, 'signer', { documentSha256: sha256, ...(locale ? { consent: buyOrderConsent(locale) } : {}) })
}
