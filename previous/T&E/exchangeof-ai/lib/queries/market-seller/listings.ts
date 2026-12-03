/* The seller's own listings, commitments and the wizard's draft — every read tenant-scoped
   through `asSeller` (P1's `withSession`, RLS deciding what is visible).

   The one read that is not: the buyer's display name on a slice that has reached
   `consented`. 20 §2 keeps the buyer anonymised until then, and `core.tenant`'s policy
   lets a customer read only its own row. `buyerNameAfterConsent` therefore first proves,
   inside the seller's own session, that the slice is the seller's and is at or past
   `consented`, and only then reads that single `display_name` as app_staff — the same
   narrow, named exception P2 makes for the session bootstrap. */
import type { CommitmentKind, EconomicStructure, InstrumentKind, ListingState, PriceMode, ProviderKind, SliceState } from '@/domain/enums'
import type { TenantContext } from '@/lib/auth/session'
import { INSTRUMENT_FOR_PROVIDER, type DraftFacts } from '@/lib/actions/market-seller/rules'
import { asStaff } from '@/lib/queries/auth/sql'
import { asSeller, dec, raw, rows, toIso, toIsoDate, type Tx } from './sql'

/* ── the seller ──────────────────────────────────────────────────────────────────────── */

export interface SellerRow {
  id: string
  slug: string
  displayName: string
  kybTier: 'T0' | 'T1' | 'T2' | 'T3'
  jurisdiction: string
  taxResidency: string
  hasTrustedPayoutAccount: boolean
  suspended: boolean
}

export async function sellerRow(tx: Tx): Promise<SellerRow | null> {
  const found = await rows<{
    id: string; slug: string; display_name: string; kyb_tier: SellerRow['kybTier']; jurisdiction: string; tax_residency: string; payout: boolean; suspended: boolean
  }>(
    tx,
    raw`select t.id::text, t.slug, t.display_name, t.kyb_tier::text as kyb_tier, t.jurisdiction, t.tax_residency,
               exists (select 1 from compliance.trusted_payout_account p where p.tenant_id = t.id and p.active) as payout,
               exists (select 1 from compliance.sanction_event e where e.tenant_id = t.id and e.lifted_at is null
                         and e.step in ('suspended', 'delisted')) as suspended
          from core.tenant t where t.id = core.current_tenant()`,
  )
  const r = found[0]
  return r
    ? {
        id: r.id,
        slug: r.slug,
        displayName: r.display_name,
        kybTier: r.kyb_tier,
        jurisdiction: r.jurisdiction.trim(),
        taxResidency: r.tax_residency.trim(),
        hasTrustedPayoutAccount: r.payout,
        suspended: r.suspended,
      }
    : null
}

/* Has this organisation signed the acknowledgement of finality (20 §7)?

   A tenant-level fact, true or false before step 1 — and the wizard used to discover it only
   at step 8, `signAndSubmitAction`, after the seller had chosen a commitment, sized a slice,
   filed a provenance declaration, polled an external attestation, computed a corridor and
   passed the sanctions screen. Every one of those writes a real row. The page reads it here
   so it can say no at the door.

   The predicate is a deliberate copy of the one in lib/actions/market-seller/wizard.ts
   rather than a generalisation of it: a gate that disagrees with the action it guards is
   worse than no gate at all. If one changes, change both. */
export async function finalityAcknowledged(tx: Tx): Promise<boolean> {
  const found = await rows<{ present: boolean }>(
    tx,
    raw`select exists (
          select 1 from core.acknowledgement
           where tenant_id = core.current_tenant() and kind = 'finality'
        ) as present`,
  )
  return found[0]?.present === true
}

/** The finality acknowledgement with WHEN it was signed (Sell screen 3 says "signed on
 *  <date>"), or null. Same predicate as `finalityAcknowledged`, the earliest signature. */
export async function finalityAcknowledgement(tx: Tx): Promise<{ signedAt: string } | null> {
  const found = await rows<{ signed_at: Date | string }>(
    tx,
    raw`select signed_at from core.acknowledgement
         where tenant_id = core.current_tenant() and kind = 'finality'
         order by signed_at limit 1`,
  )
  const at = found[0] ? toIso(found[0].signed_at) : null
  return at ? { signedAt: at } : null
}

/* ── commitments ─────────────────────────────────────────────────────────────────────── */

export interface CommitmentRow {
  id: string
  label: string
  provider: ProviderKind
  kind: CommitmentKind
  instrument: InstrumentKind | null
  amount: string
  currency: string
  startsOn: string
  endsOn: string
  dataQuality: string
  promotional: boolean
  modelLocked: boolean
  lockedModels: string[]
  committedRate: string | null
  committedRateUnit: string | null
  committedRateCurrency: string | null
  terminationFee: string | null
  terminationFeeCurrency: string | null
  sourceDocumentId: string | null
  verifiedAt: string | null
  /** 0201: prepaid | take_or_pay as verified with the terms; null = unknown (16 §4.4). Sell
   *  reads it through `rules.sellStructureOf` (SEC-024) — the seller never chooses it. */
  economicStructure: EconomicStructure | null
  /** B1-S N-2 (0206): the terms not entered yet; `rules.commitmentRefusal` answers
   *  `terms_not_entered` before `unverified_commitment` while any is pending. */
  termsPending: string[]
  /** When the commitment was first saved (ISO). The Sell picker lists the newest first. */
  createdAt: string
}

type CommitmentDb = {
  id: string; label: string; provider: ProviderKind; kind: CommitmentKind; amount: string; currency: string
  starts_on: Date | string; ends_on: Date | string; data_quality: string; promotional: boolean
  model_locked: boolean; locked_models: string[] | null
  committed_rate: string | null; committed_rate_unit: string | null; committed_rate_currency: string | null
  termination_fee: string | null; termination_fee_currency: string | null; source_document_id: string | null; verified_at: Date | string | null
  economic_structure: EconomicStructure | null
  terms_pending: string[] | null
  created_at: Date | string
}

function commitmentOf(r: CommitmentDb): CommitmentRow {
  return {
    id: r.id,
    label: r.label,
    provider: r.provider,
    kind: r.kind,
    instrument: INSTRUMENT_FOR_PROVIDER[r.provider] ?? null,
    amount: r.amount,
    currency: r.currency.trim(),
    startsOn: toIsoDate(r.starts_on) ?? '',
    endsOn: toIsoDate(r.ends_on) ?? '',
    dataQuality: r.data_quality,
    promotional: r.promotional,
    modelLocked: r.model_locked,
    lockedModels: r.locked_models ?? [],
    committedRate: r.committed_rate,
    committedRateUnit: r.committed_rate_unit,
    committedRateCurrency: r.committed_rate_currency?.trim() ?? null,
    terminationFee: r.termination_fee,
    terminationFeeCurrency: r.termination_fee_currency?.trim() ?? null,
    sourceDocumentId: r.source_document_id,
    verifiedAt: toIso(r.verified_at),
    economicStructure: r.economic_structure,
    termsPending: r.terms_pending ?? [],
    createdAt: toIso(r.created_at) ?? '',
  }
}

const COMMITMENT_COLUMNS = raw`c.id::text, c.label, c.provider::text as provider, c.kind::text as kind, c.amount::text as amount, c.currency,
  c.starts_on, c.ends_on, c.data_quality::text as data_quality, c.promotional, c.model_locked, c.locked_models,
  c.committed_rate::text as committed_rate, c.committed_rate_unit, c.committed_rate_currency,
  c.termination_fee::text as termination_fee, c.termination_fee_currency, c.source_document_id::text as source_document_id, c.verified_at,
  c.economic_structure::text as economic_structure, c.terms_pending, c.created_at`

/** Every commitment of the organisation, umbrella leaves included; the wizard decides which
 *  are listable (rules.commitmentRefusal) and shows the rest WITH the reason. */
export async function commitmentsOf(tx: Tx): Promise<CommitmentRow[]> {
  const found = await rows<CommitmentDb>(tx, raw`select ${COMMITMENT_COLUMNS} from register.commitment c order by c.ends_on, c.label`)
  return found.map(commitmentOf)
}

export async function commitmentById(tx: Tx, id: string): Promise<CommitmentRow | null> {
  const found = await rows<CommitmentDb>(tx, raw`select ${COMMITMENT_COLUMNS} from register.commitment c where c.id = ${id}::uuid`)
  return found[0] ? commitmentOf(found[0]) : null
}

/** 08 §2.3 listing cap inputs: units already on live listings of this commitment, and units
 *  already delivered (executed onward) from it. */
export async function capInputs(tx: Tx, commitmentId: string, excludeListingId: string | null): Promise<{ alreadyListed: string; delivered: string }> {
  const found = await rows<{ listed: string | null; delivered: string | null }>(
    tx,
    raw`select
          (select coalesce(sum(l.units), 0)::text from market.listing l
            where l.commitment_id = ${commitmentId}::uuid
              and l.state in ('intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed')
              and (${excludeListingId}::uuid is null or l.id <> ${excludeListingId}::uuid)) as listed,
          (select coalesce(sum(s.units), 0)::text from market.slice s join market.listing l on l.id = s.listing_id
            where l.commitment_id = ${commitmentId}::uuid and s.state in ('executed', 'settled', 'printed')) as delivered`,
  )
  return { alreadyListed: found[0]?.listed ?? '0', delivered: found[0]?.delivered ?? '0' }
}

/* ── listings ────────────────────────────────────────────────────────────────────────── */

export interface ListingSummary {
  id: string
  state: ListingState
  instrument: InstrumentKind
  provider: ProviderKind
  commitmentLabel: string
  units: string
  unitsAvailable: string
  unit: string
  expiresOn: string
  transferBy: string | null
  corridorStatus: 'open' | 'empty' | null
  consentStatus: 'standing' | 'obtainable' | 'unknown'
  attestationStrength: 'strong' | 'weak' | null
  priceMode: PriceMode
  settlementCurrency: 'USD' | 'TRY'
  screenBand: 'green' | 'amber' | 'red' | null
  exitReason: string | null
  /** When the listing entered its current state (the stamp for that state, or intake). */
  enteredStateAt: string
  intakeAt: string
  /** The latest slice on the listing, if a match exists. */
  sliceState: SliceState | null
}

type ListingSummaryDb = {
  id: string; state: ListingState; instrument: InstrumentKind; provider: ProviderKind; label: string
  units: string; units_available: string; unit: string; expires_on: Date | string; transfer_by: Date | string | null
  corridor_status: 'open' | 'empty' | null; consent_status: ListingSummary['consentStatus']; attestation_strength: 'strong' | 'weak' | null
  price_mode: PriceMode; settlement_currency: 'USD' | 'TRY'; screen_band: ListingSummary['screenBand']; exit_reason: string | null
  entered: Date | string; intake_at: Date | string; slice_state: SliceState | null
}

const SUMMARY_SELECT = raw`select l.id::text, l.state::text as state, r.instrument::text as instrument, r.provider::text as provider, c.label,
    l.units::text as units, l.units_available::text as units_available, l.unit, l.expires_on, l.transfer_by,
    l.corridor_status::text as corridor_status, l.consent_status::text as consent_status,
    l.attestation_strength::text as attestation_strength, l.price_mode_at_listing::text as price_mode,
    l.settlement_currency, l.screen_band::text as screen_band, l.exit_reason,
    coalesce(l.exited_at, l.listed_at, l.consent_precheck_at, l.kyb_cleared_at, l.attested_at, l.intake_at) as entered,
    l.intake_at,
    (select s.state::text from market.slice s where s.listing_id = l.id order by s.matched_at desc limit 1) as slice_state
  from market.listing l
  join market.instrument_rule r on r.id = l.instrument_rule_id
  join register.commitment c on c.id = l.commitment_id`

function summaryOf(r: ListingSummaryDb): ListingSummary {
  return {
    id: r.id,
    state: r.state,
    instrument: r.instrument,
    provider: r.provider,
    commitmentLabel: r.label,
    units: r.units,
    unitsAvailable: r.units_available,
    unit: r.unit,
    expiresOn: toIsoDate(r.expires_on) ?? '',
    transferBy: toIsoDate(r.transfer_by),
    corridorStatus: r.corridor_status,
    consentStatus: r.consent_status,
    attestationStrength: r.attestation_strength,
    priceMode: r.price_mode,
    settlementCurrency: (r.settlement_currency.trim() as 'USD' | 'TRY'),
    screenBand: r.screen_band,
    exitReason: r.exit_reason,
    enteredStateAt: toIso(r.entered) ?? '',
    intakeAt: toIso(r.intake_at) ?? '',
    sliceState: r.slice_state,
  }
}

/** This organisation's listing ids, under its OWN session (RLS returns only its rows) — how
 *  the Market workspace tells a buyer officer which board rows its own signing officer posted
 *  (never liftable: match() refuses self_match). */
export async function ownListingIds(tx: Tx): Promise<Set<string>> {
  const found = await rows<{ id: string }>(tx, raw`select l.id::text as id from market.listing l where l.tenant_id = core.current_tenant()`)
  return new Set(found.map((r) => r.id))
}

export async function listingSummaries(tx: Tx): Promise<ListingSummary[]> {
  const found = await rows<ListingSummaryDb>(tx, raw`${SUMMARY_SELECT} order by l.intake_at desc`)
  return found.map(summaryOf)
}

export interface ListingDetail extends ListingSummary {
  tenantId: string
  commitmentId: string
  instrumentRuleId: string
  region: string
  dataClass: string
  minLot: string | null
  divisible: boolean
  constraints: Record<string, unknown>
  economicStructure: 'prepaid' | 'take_or_pay'
  committedRate: string
  committedRateCurrency: string
  exitCost: string | null
  useValue: string
  remainingTermDays: number | null
  ask: string | null
  askCurrency: string | null
  sellerKybTier: string
  jurisdictionPair: string
  book: 'usd_cross_border' | 'try_domestic'
  corridorCeiling: string | null
  corridorFloor: string | null
  corridorGap: string | null
  corridorReferenceBasis: string | null
  corridorEngineVersion: string
  corridorComputedAt: string | null
  screenBasis: Record<string, unknown> | null
  screenComparatorKind: 'list_rate_equivalent' | 'index' | null
  screenRatio: string | null
  screenedAt: string | null
  /** SEC2-004: the lowest price per unit a desk or RFQ seller accepts, written once with the
   *  screen and signed in the seller schedule; null on a posted offer and before the screen. */
  sellerFloorPrice: string | null
  attestationPolledAt: string | null
  stamps: Record<'intake' | 'attested' | 'kyb_cleared' | 'consent_precheck' | 'listed' | 'exited', string | null>
  evidencePackId: string | null
  instrumentConsentCycleP50: number | null
}

export async function listingDetail(tx: Tx, id: string): Promise<ListingDetail | null> {
  const found = await rows<ListingSummaryDb & {
    tenant_id: string; commitment_id: string; instrument_rule_id: string; region: string; data_class: string; min_lot: string | null
    divisible: boolean; constraints: Record<string, unknown> | string | null; economic_structure: 'prepaid' | 'take_or_pay'
    committed_rate: string; committed_rate_currency: string; exit_cost: string | null; use_value: string; remaining_term_days: number | null
    ask: string | null; ask_currency: string | null; seller_kyb_tier: string; jurisdiction_pair: string; book: ListingDetail['book']
    corridor_ceiling: string | null; corridor_floor: string | null; corridor_gap: string | null; corridor_reference_basis: string | null
    corridor_engine_version: string; corridor_computed_at: Date | string | null; screen_basis: Record<string, unknown> | string | null
    screen_comparator_kind: ListingDetail['screenComparatorKind']; screen_ratio: string | null; screened_at: Date | string | null
    seller_floor_price: string | null
    attestation_polled_at: Date | string | null; attested_at: Date | string | null; kyb_cleared_at: Date | string | null
    consent_precheck_at: Date | string | null; listed_at: Date | string | null; exited_at: Date | string | null; evidence_pack_id: string | null
    consent_cycle_days_p50: number | null
  }>(
    tx,
    raw`select l.id::text, l.state::text as state, r.instrument::text as instrument, r.provider::text as provider, c.label,
          l.units::text as units, l.units_available::text as units_available, l.unit, l.expires_on, l.transfer_by,
          l.corridor_status::text as corridor_status, l.consent_status::text as consent_status,
          l.attestation_strength::text as attestation_strength, l.price_mode_at_listing::text as price_mode,
          l.settlement_currency, l.screen_band::text as screen_band, l.exit_reason,
          coalesce(l.exited_at, l.listed_at, l.consent_precheck_at, l.kyb_cleared_at, l.attested_at, l.intake_at) as entered,
          l.intake_at,
          (select s.state::text from market.slice s where s.listing_id = l.id order by s.matched_at desc limit 1) as slice_state,
          l.tenant_id::text, l.commitment_id::text, l.instrument_rule_id::text, r.region, r.data_class,
          l.min_lot::text as min_lot, l.divisible, l.constraints, l.economic_structure::text as economic_structure,
          l.committed_rate::text as committed_rate, l.committed_rate_currency, l.exit_cost::text as exit_cost,
          l.use_value::text as use_value, l.remaining_term_days, l.ask::text as ask, l.ask_currency,
          l.seller_kyb_tier::text as seller_kyb_tier, l.jurisdiction_pair, l.book::text as book,
          l.corridor_ceiling::text as corridor_ceiling, l.corridor_floor::text as corridor_floor, l.corridor_gap::text as corridor_gap,
          l.corridor_reference_basis, l.corridor_engine_version, l.corridor_computed_at, l.screen_basis,
          l.screen_comparator_kind::text as screen_comparator_kind, l.screen_ratio::text as screen_ratio, l.screened_at,
          l.seller_floor_price::text as seller_floor_price,
          l.attestation_polled_at, l.attested_at, l.kyb_cleared_at, l.consent_precheck_at, l.listed_at, l.exited_at,
          l.evidence_pack_id::text as evidence_pack_id, r.consent_cycle_days_p50
        from market.listing l
        join market.instrument_rule r on r.id = l.instrument_rule_id
        join register.commitment c on c.id = l.commitment_id
       where l.id = ${id}::uuid`,
  )
  const r = found[0]
  if (!r) return null
  return {
    ...summaryOf(r),
    tenantId: r.tenant_id,
    commitmentId: r.commitment_id,
    instrumentRuleId: r.instrument_rule_id,
    region: r.region,
    dataClass: r.data_class,
    minLot: dec(r.min_lot),
    divisible: r.divisible,
    constraints: jsonOf(r.constraints) ?? {},
    economicStructure: r.economic_structure,
    committedRate: r.committed_rate,
    committedRateCurrency: r.committed_rate_currency.trim(),
    exitCost: r.exit_cost,
    useValue: r.use_value,
    remainingTermDays: r.remaining_term_days,
    ask: r.ask,
    askCurrency: r.ask_currency?.trim() ?? null,
    sellerKybTier: r.seller_kyb_tier,
    jurisdictionPair: r.jurisdiction_pair,
    book: r.book,
    corridorCeiling: r.corridor_ceiling,
    corridorFloor: r.corridor_floor,
    corridorGap: r.corridor_gap,
    corridorReferenceBasis: r.corridor_reference_basis,
    corridorEngineVersion: r.corridor_engine_version,
    corridorComputedAt: toIso(r.corridor_computed_at),
    screenBasis: jsonOf(r.screen_basis),
    screenComparatorKind: r.screen_comparator_kind,
    screenRatio: r.screen_ratio,
    screenedAt: toIso(r.screened_at),
    sellerFloorPrice: r.seller_floor_price,
    attestationPolledAt: toIso(r.attestation_polled_at),
    stamps: {
      intake: toIso(r.intake_at),
      attested: toIso(r.attested_at),
      kyb_cleared: toIso(r.kyb_cleared_at),
      consent_precheck: toIso(r.consent_precheck_at),
      listed: toIso(r.listed_at),
      exited: toIso(r.exited_at),
    },
    evidencePackId: r.evidence_pack_id,
    instrumentConsentCycleP50: r.consent_cycle_days_p50,
  }
}

function jsonOf(v: Record<string, unknown> | string | null): Record<string, unknown> | null {
  if (v === null) return null
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as Record<string, unknown>
    } catch {
      return null
    }
  }
  return v
}

/** One slice of the seller's own listing. Nothing about the buyer or the provider's people
 *  (LP-5, ADR-0012): the buyer's id and the consent authority's name were selected here and
 *  never drawn. The buyer is named only after consent, by `buyerNameAfterConsent` below. */
export interface SliceRow {
  id: string
  state: SliceState
  units: string
  matchedAt: string
  consentRequestedAt: string | null
  consentedAt: string | null
  fundsCollectedAt: string | null
  executedAt: string | null
  settledAt: string | null
  printedAt: string | null
  exitedAt: string | null
  exitReason: string | null
  fundingPending: boolean
  price: string | null
  priceCurrency: string | null
  corridorSnapshot: Record<string, unknown> | null
  buyerDocumentedCosts: string | null
  costsCurrency: string | null
  isPrint: boolean | null
  evidencePackId: string | null
  evidenceComplete: boolean | null
  consentSentAt: string | null
}

export async function slicesOf(tx: Tx, listingId: string): Promise<SliceRow[]> {
  const found = await rows<{
    id: string; state: SliceState; units: string; matched_at: Date | string; consent_requested_at: Date | string | null
    consented_at: Date | string | null; funds_collected_at: Date | string | null; executed_at: Date | string | null; settled_at: Date | string | null
    printed_at: Date | string | null; exited_at: Date | string | null; exit_reason: string | null; funding_pending: boolean
    price: string | null; price_currency: string | null; corridor_snapshot: Record<string, unknown> | string | null
    buyer_documented_costs: string | null; costs_currency: string | null; is_print: boolean | null
    evidence_pack_id: string | null; complete: boolean | null; sent_at: Date | string | null
  }>(
    tx,
    raw`select s.id::text, s.state::text as state, s.units::text as units, s.matched_at,
          s.consent_requested_at, s.consented_at, s.funds_collected_at, s.executed_at, s.settled_at, s.printed_at, s.exited_at, s.exit_reason,
          s.funding_pending, m.price_per_unit::text as price, m.price_currency, m.corridor_snapshot,
          m.buyer_documented_costs::text as buyer_documented_costs, m.costs_currency, m.is_print,
          p.id::text as evidence_pack_id, p.complete,
          (select cr.sent_at from market.consent_request cr where cr.slice_id = s.id order by cr.sent_at desc nulls last limit 1) as sent_at
        from market.slice s
        left join market.match m on m.slice_id = s.id
        left join market.evidence_pack p on p.slice_id = s.id
       where s.listing_id = ${listingId}::uuid
       order by s.matched_at`,
  )
  return found.map((s) => ({
    id: s.id,
    state: s.state,
    units: s.units,
    matchedAt: toIso(s.matched_at) ?? '',
    consentRequestedAt: toIso(s.consent_requested_at),
    consentedAt: toIso(s.consented_at),
    fundsCollectedAt: toIso(s.funds_collected_at),
    executedAt: toIso(s.executed_at),
    settledAt: toIso(s.settled_at),
    printedAt: toIso(s.printed_at),
    exitedAt: toIso(s.exited_at),
    exitReason: s.exit_reason,
    fundingPending: s.funding_pending,
    price: s.price,
    priceCurrency: s.price_currency?.trim() ?? null,
    corridorSnapshot: jsonOf(s.corridor_snapshot),
    buyerDocumentedCosts: s.buyer_documented_costs,
    costsCurrency: s.costs_currency?.trim() ?? null,
    isPrint: s.is_print,
    evidencePackId: s.evidence_pack_id,
    evidenceComplete: s.complete,
    consentSentAt: toIso(s.sent_at),
  }))
}

const REVEALED_SLICE_STATES: readonly SliceState[] = ['consented', 'executed', 'settled', 'printed', 'failed_execution', 'refunded']

/** See the header: the buyer's name, only for the seller's own slice at or past consent. */
export async function buyerNameAfterConsent(ctx: TenantContext, sliceId: string): Promise<string | null> {
  const proof = await asSeller(ctx, (tx) =>
    rows<{ buyer: string; state: SliceState }>(
      tx,
      raw`select s.buyer_tenant_id::text as buyer, s.state::text as state from market.slice s
           where s.id = ${sliceId}::uuid and s.tenant_id = core.current_tenant()`,
    ),
  )
  const p = proof[0]
  if (!p || !REVEALED_SLICE_STATES.includes(p.state)) return null
  const named = await asStaff(ctx.userId, (tx) =>
    rows<{ display_name: string }>(tx, raw`select display_name from core.tenant where id = ${p.buyer}::uuid`),
  )
  return named[0]?.display_name ?? null
}

/* ── the wizard's side tables ────────────────────────────────────────────────────────── */

export interface DeclarationRow {
  id: string
  signedAt: string
  manualReview: boolean
  fromCreditBroker: boolean
  promotionalAny: boolean
  grantedAny: boolean
  thirdPartyAcquired: boolean
  noDispute: boolean
  agreementPermitsDelivery: boolean
  notEncumbered: boolean
  acquisitionDate: string | null
  channel: string | null
  counterparty: string | null
  documentId: string | null
  retainUntil: string
}

export async function declarationOf(tx: Tx, listingId: string): Promise<DeclarationRow | null> {
  const found = await rows<{
    id: string; signed_at: Date | string; manual_review: boolean; from_credit_broker: boolean; promotional_any: boolean; granted_any: boolean
    third_party_acquired: boolean; no_dispute: boolean; agreement_permits_delivery: boolean; not_encumbered: boolean
    acquisition_date: Date | string | null; channel: string | null; counterparty: string | null; document_id: string | null; retain_until: Date | string
  }>(
    tx,
    raw`select id::text, signed_at, manual_review, from_credit_broker, promotional_any, granted_any, third_party_acquired, no_dispute,
               agreement_permits_delivery, not_encumbered, acquisition_date, channel, counterparty, document_id::text as document_id, retain_until
          from compliance.provenance_declaration where listing_id = ${listingId}::uuid`,
  )
  const r = found[0]
  return r
    ? {
        id: r.id,
        signedAt: toIso(r.signed_at) ?? '',
        manualReview: r.manual_review,
        fromCreditBroker: r.from_credit_broker,
        promotionalAny: r.promotional_any,
        grantedAny: r.granted_any,
        thirdPartyAcquired: r.third_party_acquired,
        noDispute: r.no_dispute,
        agreementPermitsDelivery: r.agreement_permits_delivery,
        notEncumbered: r.not_encumbered,
        acquisitionDate: toIsoDate(r.acquisition_date),
        channel: r.channel,
        counterparty: r.counterparty,
        documentId: r.document_id,
        retainUntil: toIsoDate(r.retain_until) ?? '',
      }
    : null
}

export interface PollRow {
  id: string
  polledAt: string
  strength: 'strong' | 'weak'
  remainingUnits: string | null
  result: 'ok' | 'fail'
}

export async function latestPoll(tx: Tx, listingId: string): Promise<PollRow | null> {
  const found = await rows<{ id: string; polled_at: Date | string; strength: 'strong' | 'weak'; remaining_units: string | null; result: 'ok' | 'fail' }>(
    tx,
    raw`select id::text, polled_at, strength::text as strength, remaining_units::text as remaining_units, result
          from market.attestation_poll where listing_id = ${listingId}::uuid order by polled_at desc limit 1`,
  )
  const r = found[0]
  return r ? { id: r.id, polledAt: toIso(r.polled_at) ?? '', strength: r.strength, remainingUnits: r.remaining_units, result: r.result } : null
}

export interface ProbeReceiptRow {
  id: string
  documentId: string
  sha256: string
  observedAt: string
  acceptedAt: string | null
}

export async function probeReceiptsOf(tx: Tx, listingId: string): Promise<ProbeReceiptRow[]> {
  const found = await rows<{ id: string; document_id: string; sha256: string; observed_at: Date | string; accepted_at: Date | string | null }>(
    tx,
    raw`select r.id::text, r.document_id::text as document_id, d.sha256, r.observed_at, r.accepted_at
          from market.seller_probe_receipt r join core.document d on d.id = r.document_id
         where r.listing_id = ${listingId}::uuid order by r.observed_at desc`,
  )
  return found.map((r) => ({ id: r.id, documentId: r.document_id, sha256: r.sha256.trim(), observedAt: toIso(r.observed_at) ?? '', acceptedAt: toIso(r.accepted_at) }))
}

export interface ScreenHoldRow {
  reviewId: string | null
  openedAt: string | null
  dueAt: string | null
  outcome: 'approved' | 'rejected' | null
  distressSignedAt: string | null
  distressExpiryWithinDays: number | null
}

export async function screenHoldOf(tx: Tx, listingId: string): Promise<ScreenHoldRow> {
  const found = await rows<{ review_id: string | null; opened_at: Date | string | null; due_at: Date | string | null; outcome: 'approved' | 'rejected' | null; distress_at: Date | string | null; within: number | null }>(
    tx,
    raw`select
          (select r.id::text from compliance.screen_review r where r.listing_id = ${listingId}::uuid order by r.opened_at desc limit 1) as review_id,
          (select r.opened_at from compliance.screen_review r where r.listing_id = ${listingId}::uuid order by r.opened_at desc limit 1) as opened_at,
          (select r.due_at from compliance.screen_review r where r.listing_id = ${listingId}::uuid order by r.opened_at desc limit 1) as due_at,
          (select r.outcome from compliance.screen_review r where r.listing_id = ${listingId}::uuid order by r.opened_at desc limit 1) as outcome,
          (select d.at from compliance.distress_attestation d where d.listing_id = ${listingId}::uuid) as distress_at,
          (select d.expiry_within_days from compliance.distress_attestation d where d.listing_id = ${listingId}::uuid) as within`,
  )
  const r = found[0]
  return {
    reviewId: r?.review_id ?? null,
    openedAt: toIso(r?.opened_at ?? null),
    dueAt: toIso(r?.due_at ?? null),
    outcome: r?.outcome ?? null,
    distressSignedAt: toIso(r?.distress_at ?? null),
    distressExpiryWithinDays: r?.within ?? null,
  }
}

/** The wizard's progress facts, straight from the rows the steps wrote. */
export async function draftFacts(tx: Tx, listingId: string): Promise<(DraftFacts & { commitmentId: string }) | null> {
  const found = await rows<{
    state: ListingState; commitment_id: string; declared: boolean; poll_result: 'ok' | 'fail' | null; strength: 'strong' | 'weak' | null
    instrument: InstrumentKind; receipts: number; corridor_status: 'open' | 'empty' | null; screen_band: 'green' | 'amber' | 'red' | null
    distress: boolean; transfer_by: Date | string | null
  }>(
    tx,
    raw`select l.state::text as state, l.commitment_id::text as commitment_id,
               exists (select 1 from compliance.provenance_declaration d where d.listing_id = l.id) as declared,
               (select p.result from market.attestation_poll p where p.listing_id = l.id order by p.polled_at desc limit 1) as poll_result,
               (select p.strength::text from market.attestation_poll p where p.listing_id = l.id order by p.polled_at desc limit 1) as strength,
               r.instrument::text as instrument,
               (select count(*)::int from market.seller_probe_receipt x where x.listing_id = l.id) as receipts,
               l.corridor_status::text as corridor_status, l.screen_band::text as screen_band,
               exists (select 1 from compliance.distress_attestation d where d.listing_id = l.id) as distress,
               l.transfer_by
          from market.listing l join market.instrument_rule r on r.id = l.instrument_rule_id
         where l.id = ${listingId}::uuid`,
  )
  const r = found[0]
  if (!r) return null
  const weak = (r.instrument === 'openai_gc' || r.instrument === 'anthropic_pt') && r.strength === 'weak' && r.receipts === 0
  return {
    commitmentId: r.commitment_id,
    state: r.state,
    declared: r.declared,
    attestation: r.poll_result === null ? 'none' : r.poll_result === 'fail' ? 'failed' : weak ? 'needs_probe_receipt' : 'ok',
    corridorStatus: r.corridor_status,
    screenBand: r.screen_band,
    distressSigned: r.distress,
    transferBy: toIsoDate(r.transfer_by),
  }
}

/** The newest offer still at `intake` on this commitment (Sell screen 1's "You have an
 *  unfinished offer … Continue it"), or null. The tenant is named first; RLS agrees. */
export async function newestIntakeDraft(tx: Tx, commitmentId: string): Promise<{ id: string; intakeAt: string } | null> {
  const found = await rows<{ id: string; intake_at: Date | string }>(
    tx,
    raw`select l.id::text as id, l.intake_at from market.listing l
         where l.tenant_id = core.current_tenant() and l.commitment_id = ${commitmentId}::uuid and l.state = 'intake'
         order by l.intake_at desc limit 1`,
  )
  const r = found[0]
  return r ? { id: r.id, intakeAt: toIso(r.intake_at) ?? '' } : null
}

/** Is the draft's latest ownership poll an `ok` answer from the last 24 hours (08 §2.5)?
 *  On the business clock (`ops.now()`), which is what the listing guard reads. */
export async function freshOkPoll(tx: Tx, listingId: string): Promise<boolean> {
  const found = await rows<{ fresh: boolean }>(
    tx,
    raw`select exists (
          select 1 from market.attestation_poll p
           where p.listing_id = ${listingId}::uuid
             and p.polled_at = (select max(q.polled_at) from market.attestation_poll q where q.listing_id = ${listingId}::uuid)
             and p.result = 'ok' and p.polled_at >= ops.now() - interval '24 hours'
        ) as fresh`,
  )
  return found[0]?.fresh === true
}

/** The buy side of this organisation, for the /market summary: slices where it is buyer. */
export async function buysOf(tx: Tx): Promise<{ id: string; state: SliceState; units: string; matchedAt: string; instrument: InstrumentKind | null; unit: string | null }[]> {
  const found = await rows<{ id: string; state: SliceState; units: string; matched_at: Date | string; instrument: InstrumentKind | null; unit: string | null }>(
    tx,
    // The buyer cannot read the seller's listing row (RLS), so the instrument and unit come
    // back null here; P5-D's /market/matches is the buyer's full view.
    raw`select s.id::text, s.state::text as state, s.units::text as units, s.matched_at, r.instrument::text as instrument, l.unit
          from market.slice s left join market.listing l on l.id = s.listing_id left join market.instrument_rule r on r.id = l.instrument_rule_id
         where s.buyer_tenant_id = core.current_tenant() order by s.matched_at desc limit 20`,
  )
  return found.map((s) => ({ id: s.id, state: s.state, units: s.units, matchedAt: toIso(s.matched_at) ?? '', instrument: s.instrument, unit: s.unit }))
}

export { asSeller }
