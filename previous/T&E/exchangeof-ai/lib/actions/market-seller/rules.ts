/* The seller side's decisions, as pure functions.

   Every rule a listing is refused or held on lives here, with no database, no session and
   no clock read of its own: the caller passes `today` / `now`. That is what lets
   `tests/actions/market-seller/rules.test.ts` pin each REF path to its corpus sentence
   without Postgres, and what lets the wizard page PREVIEW a refusal with exactly the same
   code the Server Action will later write into the audit trail.

   The arithmetic itself is not re-implemented: the corridor is `domain/corridor` (20 §5),
   the screen is `domain/screen` (ADR-02; 08 §2.4), the 120-day rule and the matrix are
   `domain/lifecycle`. The red ladder (08 §2.4: three reds in thirty days open the re-audit,
   five suspend) is not here any more: it is one trigger on the attempt log, whoever writes the
   attempt (db/migrations/0910_red_ladder.sql, SECURITY-R2 SEC2-008). This file decides which
   inputs those functions get and what the answer means for a listing.

   NOT `"use server"`: it exports synchronous functions and types. */
import { BUSINESS_HOUR_END, BUSINESS_HOUR_START, isBusinessDay } from '@/domain/clock'
import { corridor, effectiveAllIn, netRecovery, type CorridorResult } from '@/domain/corridor'
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import type {
  CommitmentKind,
  EconomicStructure,
  InstrumentKind,
  KybTier,
  ListingState,
  PriceMode,
  ProviderKind,
  SliceState,
} from '@/domain/enums'
import {
  LISTING_TRANSITIONS,
  SLICE_TRANSITIONS,
  addDaysToDate,
  diffDays,
  minRemainingDaysRule,
  nextStates,
  type IsoDate,
} from '@/domain/lifecycle'
import { screen, type ScreenComparator, type ScreenResult } from '@/domain/screen'
import { sellTermsPending } from '@/domain/register/terms'
import { fact } from '@/content/facts'
import type { MarketSellerRefusalCode } from './refusals'
import { fixed } from '@/lib/queries/market-seller/fixed'

export type Refusal = { code: MarketSellerRefusalCode; detail?: string }

/* ── the instrument a commitment is ───────────────────────────────────────────────────
   20 §2: `provider`, `instrument` come from `commitment.kind`. The six instruments are
   provider-specific, so the provider decides it; the commitment kind decides only the
   default economic structure (a prepaid credit is `prepaid`; every reserved, guaranteed,
   priority or minimum commitment keeps billing the holder, which is `take_or_pay`). */
export const INSTRUMENT_FOR_PROVIDER: Partial<Record<ProviderKind, InstrumentKind>> = {
  azure_foundry: 'azure_ptu',
  openai: 'openai_gc',
  google_vertex: 'vertex_gsu',
  aws_bedrock: 'bedrock_pt',
  anthropic: 'anthropic_pt',
  together: 'neocloud_top',
}

export function instrumentFor(provider: ProviderKind): InstrumentKind | null {
  return INSTRUMENT_FOR_PROVIDER[provider] ?? null
}

export function defaultEconomicStructure(kind: CommitmentKind): EconomicStructure {
  return kind === 'prepaid_credit' ? 'prepaid' : 'take_or_pay'
}

/** 08 §2.2: no read-only capacity API exists for these two, so the poll alone is weak and
 *  the seller uploads its own signed rate-limit probe receipt. */
export const WEAK_INSTRUMENTS: readonly InstrumentKind[] = ['openai_gc', 'anthropic_pt']

export function isWeakInstrument(i: InstrumentKind): boolean {
  return WEAK_INSTRUMENTS.includes(i)
}

/** 08 §2.2: "Until a read-only capacity API exists, both carry 25% collateral". A corpus
 *  figure, carried as a string so it enters copy through fmt-v0. */
export const WEAK_COLLATERAL_RATIO = '0.25'

/* ── step 1 · the commitment ─────────────────────────────────────────────────────────── */

export interface CommitmentFacts {
  promotional: boolean
  /** `register.commitment.data_quality` — the verification state. Since 9 Oct 2026 (founder,
   *  Round 3 · Stage 4) it no longer stops a sale: a verified commitment only SKIPS the
   *  automatic check of its committed rate (`committedRateCheck`). */
  dataQuality: string
  endsOn: IsoDate
  committedRate: string | null
  /** The Order Form on file (`register.commitment.source_document_id`). Read by nothing here any
   *  more: 0402 took the source-document clause out of `g_attested`, and the Order Form is an
   *  optional upload. Kept so the callers that load it need not change. */
  sourceDocumentId?: string | null
  /** B1-S N-2 (F5; W3 A3 §5.4): the terms not entered yet (`register.commitment.terms_pending`).
   *  Since 9 Oct 2026 only the two a transfer reads (`SELL_TERMS`, domain/register/terms.ts:
   *  committed rate, model lock) stop a sale; the rest wait for verification alone. Absent is
   *  none pending. */
  termsPending?: readonly string[]
  /** The instrument's list rate per unit, IN THE COMMITTED RATE'S CURRENCY (decimal string;
   *  `rateSanityListRate`, lib/queries/market-seller/reference.ts). What an unverified
   *  commitment's committed rate is checked against (`committedRateCheck`). Absent or null: the
   *  caller has no list rate to compare with, and the check is not made here — the corridor
   *  then refuses `reference_missing` on its own. */
  listRate?: string | null
}

export interface InstrumentRuleFacts {
  instrument: InstrumentKind
  refusedInWriting: boolean
  consentCycleDaysP50: number | null
  priceMode: PriceMode
  minLot: string | null
  divisible: boolean
  buyerGuarantee: boolean
  unit: string
}

/** The first reason this commitment cannot be listed, in the order a seller would want to
 *  hear them: never-listable first (R2), then the record, then time, then the provider, then
 *  the committed rate.
 *
 *  `authorityKnown` (19 §5) is decided by the commitment's provider and instrument, so it is
 *  knowable at the moment of choice — but it used to be asked only at step 7, after six
 *  further forms had each written a row, and unlike `class_refused_in_writing` and
 *  `under_120_days` that refusal does not reject the draft, so the listing was left parked
 *  at `intake` with no forward move. It is checked here now, beside the other seven, and the
 *  commitment is offered disabled with its reason. It defaults to `true` so a caller that
 *  genuinely cannot resolve the authority (a unit test of the other seven rules) is not made
 *  to invent one; every call site in the product passes the looked-up value.
 *
 *  COMMITMENT WITHOUT PAPERWORK (founder, 9 Oct 2026; plan 3a). Neither the second person's
 *  verification nor the Order Form stops a sale any more: `unverified_commitment` and
 *  `commitment_unevidenced` are no longer answered here (0402 takes the same two clauses out of
 *  `g_attested`). In their place:
 *    · `terms_not_entered` asks only the two terms a transfer reads (`SELL_TERMS`);
 *    · `committed_rate_out_of_range` — an UNVERIFIED commitment's committed rate must sit
 *      inside the sanity band around the instrument's list rate (`committedRateCheck`). Its
 *      remedy is "Ask us to check" (lib/actions/register/terms-check.ts); a verified
 *      commitment skips the check. The fresh provider poll the guard requires is unchanged. */
export function commitmentRefusal(c: CommitmentFacts, rule: InstrumentRuleFacts | null, today: IsoDate, authorityKnown = true): Refusal | null {
  if (c.promotional) return { code: 'promotional' }
  if (!rule) return { code: 'instrument_unmapped' }
  // F5, narrowed 9 Oct 2026: only the terms a transfer reads must be entered to sell.
  const pendingSell = sellTermsPending(c.termsPending)
  if (pendingSell.length > 0) return { code: 'terms_not_entered', detail: pendingSell.join(',') }
  const remaining = diffDays(today, c.endsOn)
  if (remaining <= 0) return { code: 'expired_commitment', detail: String(remaining) }
  if (rule.refusedInWriting) return { code: 'class_refused_in_writing' }
  if (!authorityKnown) return { code: 'authority_unknown' }
  const r = minRemainingDaysRule(c.endsOn, today, rule.consentCycleDaysP50 !== null)
  if (!r.passed) return { code: 'under_120_days', detail: String(remaining) }
  if (c.committedRate === null) return { code: 'committed_rate_missing' }
  const sanity = rateSanityOf(c, rule.instrument)
  if (sanity && !sanity.ok) return { code: 'committed_rate_out_of_range', detail: sanity.bound }
  return null
}

/* ── the automatic check of a committed rate (plan 3a; founder, 9 Oct 2026) ──────────────
   What replaced the second person. A committed rate is the corridor's committed side, the
   seller's fee base and the own-rate red limb of the screen, so a typo there (a TRY figure in
   a USD field, a per-hour price in a per-month field) is not harmless. A verified commitment
   was checked by a person; an unverified one is checked here: its committed rate must sit
   inside [floor, ceiling] × the instrument's list rate, both in the committed rate's currency.
   The bounds are founder-input [EST] facts (`commitment.rate_sanity_floor`, `…_ceiling`,
   content/facts.ts) until a corpus line sets them. */

export type CommittedRateCheck =
  | { ok: true; ratio: Decimal }
  /** `reference`: the list rate is not a positive number, so nothing can be compared. */
  | { ok: false; ratio: Decimal | null; bound: 'floor' | 'ceiling' | 'reference' }

/** The sanity band for an instrument, as ratios to its list rate. One band for every instrument
 *  today; `instrument` is where a per-instrument band goes when one is sourced. */
export function rateSanityBounds(instrument: InstrumentKind): { instrument: InstrumentKind; floor: Decimal; ceiling: Decimal } {
  return { instrument, floor: dec(fact('commitment.rate_sanity_floor').value), ceiling: dec(fact('commitment.rate_sanity_ceiling').value) }
}

/** Pure: is `committed` inside [floor, ceiling] × `list`? Both per unit, in the same currency.
 *  The bounds are inclusive. */
export function committedRateCheck(committed: DecimalLike, list: DecimalLike, instrument: InstrumentKind): CommittedRateCheck {
  const l = dec(list)
  if (!l.isPositive() || l.isZero()) return { ok: false, ratio: null, bound: 'reference' }
  const { floor, ceiling } = rateSanityBounds(instrument)
  const ratio = dec(committed).div(l)
  if (ratio.lt(floor)) return { ok: false, ratio, bound: 'floor' }
  if (ratio.gt(ceiling)) return { ok: false, ratio, bound: 'ceiling' }
  return { ok: true, ratio }
}

/** The check as `commitmentRefusal` asks it: null when it is not asked — a verified commitment
 *  (a person checked it), no committed rate, or no list rate from the caller. */
export function rateSanityOf(c: Pick<CommitmentFacts, 'dataQuality' | 'committedRate' | 'listRate'>, instrument: InstrumentKind): CommittedRateCheck | null {
  if (c.dataQuality === 'verified') return null
  if (c.committedRate === null || c.listRate === undefined || c.listRate === null) return null
  return committedRateCheck(c.committedRate, c.listRate, instrument)
}

/** 20 §3: the 120-day working rule, until `consent_cycle_days_p50` is measured. */
export const MIN_REMAINING_DAYS = 120

/* ── the seller's standing (W2 C0; BUILD-SPEC R5) ──────────────────────────────────────
   One check, three readers: the Market header's Sell button, Sell screen 1's checklist and
   Home's rows must agree about whether this organisation may sell at all. Every refusal is a
   real server guard (`market.guard_listing` g_kyb / g_attested, 0007): T2, the finality
   acknowledgement, a trusted payout account in the entity's own name, and no suspension. The
   facts come from `sellerStanding()` (lib/queries/market-seller/standing.ts); the order is the
   order a seller fixes them in. */
export type SellerStanding = {
  tier: KybTier
  finalitySigned: boolean
  payoutTrusted: boolean
  suspended: boolean
}

export type SellerStandingRefusal = { code: 'tier_required' | 'finality_ack_missing' | 'no_trusted_payout_account' | 'seller_suspended' }

/** The first reason this organisation may not sell, or null. Pure. */
export function sellerRefusal(s: SellerStanding): SellerStandingRefusal | null {
  if (s.tier !== 'T2' && s.tier !== 'T3') return { code: 'tier_required' }
  if (!s.finalitySigned) return { code: 'finality_ack_missing' }
  if (!s.payoutTrusted) return { code: 'no_trusted_payout_account' }
  if (s.suspended) return { code: 'seller_suspended' }
  return null
}

/* ── step 2 · the slice ──────────────────────────────────────────────────────────────── */

/** 08 §2.3, enforced at order entry: listed ≤ attested − already-listed − delivered. */
export function listingCap(attestedRemaining: DecimalLike, alreadyListed: DecimalLike, delivered: DecimalLike): Decimal {
  const cap = dec(attestedRemaining).minus(dec(alreadyListed)).minus(dec(delivered))
  return cap.isNegative() ? ZERO : cap
}

/** The two instruments denominated in dollars: one unit is one dollar of commitment (20 §2;
 *  db/seed/reference.ts lists their unit as `USD`). Every other instrument is counted in its
 *  own capacity unit (PTU-month, GSU-month, GPU-hour) bought at the committed rate. */
export const DOLLAR_INSTRUMENTS: readonly InstrumentKind[] = ['openai_gc', 'anthropic_pt']

/** What the mock provider says is left of a commitment nobody armed an attestation for
 *  (round 3, plan Part 4c): a dollar instrument has its `amount`; a unit instrument has
 *  floor(amount / committed_rate) whole units; null when the provider maps to no instrument or
 *  the commitment has no positive committed rate (nothing to divide by — the cap stays 0).
 *  Never negative. The pure statement of `mock.provider_commitment` (1203), which computes the
 *  same thing in SQL because the mock's connection cannot read the register — and
 *  tests/db/mock-adapters.test.ts holds the two to one answer. */
export function fallbackRemaining(c: { instrument: InstrumentKind | null; amount: DecimalLike; committedRate: DecimalLike | null }): Decimal | null {
  if (!c.instrument) return null
  const amount = dec(c.amount)
  if (DOLLAR_INSTRUMENTS.includes(c.instrument)) return amount.isNegative() ? ZERO : amount
  if (c.committedRate === null) return null
  const rate = dec(c.committedRate)
  if (!rate.isPositive() || rate.isZero()) return null
  const units = amount.div(rate).floor()
  return units.isNegative() ? ZERO : units
}

export function sliceRefusal(i: { units: DecimalLike; cap: DecimalLike; minLot: string | null }): Refusal | null {
  const units = dec(i.units)
  if (!units.isPositive() || units.isZero()) return { code: 'units_not_positive' }
  const cap = dec(i.cap)
  if (units.gt(cap)) return { code: 'listing_cap_exceeded', detail: fixed(cap, 6) }
  if (i.minLot !== null) {
    const lot = dec(i.minLot)
    // "The provider's own minimum increment" (20 §2): below it, or not a multiple of it.
    if (lot.isPositive() && (units.lt(lot) || !units.mod(lot).isZero())) return { code: 'below_min_lot', detail: fixed(lot, 6) }
  }
  return null
}

/** 05 §6; 20 §7; Invariant 7: the pair, the currency and the book move together. A TR
 *  seller chooses the domestic TRY book or the cross-border USD book; everyone else is
 *  cross-border. The counterparty's side of the pair is unknown until the match. */
export function settlementFor(sellerJurisdiction: string, domestic: boolean): {
  settlementCurrency: 'USD' | 'TRY'
  jurisdictionPair: string
  book: 'try_domestic' | 'usd_cross_border'
} {
  const j = sellerJurisdiction.toUpperCase().slice(0, 2)
  if (j === 'TR' && domestic) return { settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR', book: 'try_domestic' }
  return { settlementCurrency: 'USD', jurisdictionPair: `${j}-XX`, book: 'usd_cross_border' }
}

/* ── step 3 · the source-of-inventory declaration (08 §2.3) ──────────────────────────── */

export interface DeclarationAnswers {
  promotionalAny: boolean
  grantedAny: boolean
  thirdPartyAcquired: boolean
  fromCreditBroker: boolean
  noDispute: boolean
  agreementPermitsDelivery: boolean
  notEncumbered: boolean
}

export type DeclarationRoute =
  | { kind: 'reject'; code: 'credit_broker' | 'promotional' }
  | { kind: 'manual_review'; reasons: string[] }
  | { kind: 'clear' }

/** 08 §2.3: "acquired from a credit broker" is an automatic rejection; promotional,
 *  startup, trial and grant credits are never listable (R2); any other "yes" — and any
 *  "no" to the three affirmative statements — routes to manual review. */
export function routeDeclaration(a: DeclarationAnswers): DeclarationRoute {
  if (a.fromCreditBroker) return { kind: 'reject', code: 'credit_broker' }
  if (a.promotionalAny || a.grantedAny) return { kind: 'reject', code: 'promotional' }
  const reasons: string[] = []
  if (a.thirdPartyAcquired) reasons.push('third_party_acquired')
  if (!a.noDispute) reasons.push('dispute_or_notice')
  if (!a.agreementPermitsDelivery) reasons.push('agreement_does_not_permit_delivery')
  if (!a.notEncumbered) reasons.push('encumbered_elsewhere')
  return reasons.length ? { kind: 'manual_review', reasons } : { kind: 'clear' }
}

/** 08 §2.3: "retained eight years". Calendar years on the date string, no Date built. */
export function retainUntil(today: IsoDate, years = 8): IsoDate {
  const [y, m, d] = today.split('-')
  const target = `${String(parseInt(y, 10) + years).padStart(4, '0')}-${m}-${d}`
  // 29 February → 28 February in a non-leap target year.
  return m === '02' && d === '29' && !isLeap(parseInt(y, 10) + years) ? `${target.slice(0, 8)}28` : target
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

/* ── step 4 · the attestation (08 §2.2, §2.5) ────────────────────────────────────────── */

export interface PollFacts {
  status: 'active' | 'exhausted' | 'expired' | 'not_found' | 'promotional'
  hardFail: boolean
  strength: 'strong' | 'weak'
  remaining: string | null
}

export type AttestationVerdict =
  | { kind: 'ok'; strength: 'strong' | 'weak' }
  | { kind: 'needs_probe_receipt'; strength: 'weak' }
  | { kind: 'refused'; code: 'attestation_failed' | 'listing_cap_exceeded' | 'promotional'; detail?: string }

export function attestationVerdict(p: PollFacts, units: DecimalLike, instrument: InstrumentKind, hasProbeReceipt: boolean): AttestationVerdict {
  if (p.status === 'promotional') return { kind: 'refused', code: 'promotional' }
  if (p.hardFail || p.status !== 'active') return { kind: 'refused', code: 'attestation_failed', detail: p.status }
  // A3: the attestation carries the commitment's remaining units; a slice larger than
  // what the provider says is left is a double listing waiting to happen.
  if (p.remaining !== null && dec(units).gt(dec(p.remaining))) {
    return { kind: 'refused', code: 'listing_cap_exceeded', detail: fixed(dec(p.remaining), 6) }
  }
  if (isWeakInstrument(instrument) && p.strength === 'weak' && !hasProbeReceipt) return { kind: 'needs_probe_receipt', strength: 'weak' }
  return { kind: 'ok', strength: p.strength }
}

/* ── step 5 · the corridor (20 §5; 20 §6) ────────────────────────────────────────────── */

export interface FeeRates {
  /** `market.fee_schedule` seller rate for the listing's price mode. */
  sellerRate: string
  /** Buyer rate — non-zero only in posted mode with the buyer guarantee (20 §6). */
  buyerRate: string
}

export interface CorridorFacts {
  structure: EconomicStructure
  /** In the settlement currency, per unit. */
  listRate: string
  /** In the settlement currency, per unit. */
  committedRate: string
  exitCostPerUnit: string | null
  useValuePerUnit: string
  fees: FeeRates
}

/** What `listing.corridor_reference_basis` stores: the reference, its date and basis, and
 *  every input the corridor was computed from, so the page can recompute the three movers
 *  and an auditor can recompute the corridor without the reference tables as they are now. */
export interface CorridorBasis {
  kind: 'list_rate_equivalent'
  instrument_list_rate_id: string
  rate_basis: 'list' | 'derived'
  list_rate: string
  list_rate_currency: string
  observed_at: string
  source: string
  /** True when the basis is derived OR converted into the settlement currency — the corridor widens. */
  derived: boolean
  fx: { id: string; rate: string; rate_date: string } | null
  forecast_as_of: string | null
  facts: CorridorFacts
  fee_schedule_code: string
  fee_provenance: string
}

/* THE ONE WAY `listing.corridor_reference_basis` IS READ.

   The column is `text` holding JSON, and four pages did `JSON.parse(raw) as CorridorBasis`
   with no guard. Any row whose value is not an object therefore threw during the server
   render — a 200 with a broken page, which is the failure mode that hides from a
   status-code crawl.

   Twenty seeded rows are exactly that: db/seed/{market-buyer,transfers,provider}.ts write
   the bare comparator kind `list_rate_equivalent` where the basis object belongs. Those
   seeds are fixed, but the guard stays: a cast is not a parse, and a column the product
   reads as JSON must not be able to take a page down when it holds something else. A basis
   that cannot be read is a basis the page does not have, which every caller already handles
   — the type has always been `CorridorBasis | null`. */
export function corridorBasisOf(raw: string | null): CorridorBasis | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    return (parsed as CorridorBasis).kind === 'list_rate_equivalent' ? (parsed as CorridorBasis) : null
  } catch {
    return null
  }
}

export interface CorridorView extends CorridorResult {
  providerBillingPerUnit: Decimal
  /** 20 §5 Display: transfer price at the ceiling + provider billing + buyer fee. */
  allInAtCeiling: Decimal
  allInAtFloor: Decimal
  /** 20 §5 Display: transfer price − seller fee; negative when the seller pays. */
  netRecoveryAtCeiling: Decimal
  netRecoveryAtFloor: Decimal
}

/** v0 computes the listing corridor WITHOUT the launch waiver: the floor a listing is held
 *  to is the one with the fee in it, and the waiver is shown as the first of the three
 *  things that could move an empty corridor (ADR-18 — it never overrides one). */
export function corridorFor(f: CorridorFacts): CorridorView {
  const r = corridor({
    structure: f.structure,
    listRate: f.listRate,
    committed: f.committedRate,
    exitCost: f.exitCostPerUnit,
    useValue: f.useValuePerUnit,
    sellerFeeRate: f.fees.sellerRate,
    buyerFeeRate: f.fees.buyerRate,
    waiver: false,
  })
  const providerBillingPerUnit = f.structure === 'prepaid' ? ZERO : dec(f.committedRate)
  return {
    ...r,
    providerBillingPerUnit,
    allInAtCeiling: effectiveAllIn(r.ceiling, providerBillingPerUnit, r.buyerFeePerUnit),
    allInAtFloor: effectiveAllIn(r.floor, providerBillingPerUnit, r.buyerFeePerUnit),
    netRecoveryAtCeiling: netRecovery(r.ceiling, r.sellerFeePerUnit),
    netRecoveryAtFloor: netRecovery(r.floor, r.sellerFeePerUnit),
  }
}

/* THE PRICE AGAINST THE CEILING (20 §5; the transfer walk, Z9, 10 Oct 2026). The ceiling is
   `list − provider billing − buyer fee`: a transfer price above it costs the buyer, all-in, more
   than the provider charges at list for the same units, so no buyer is better off and the match
   is refused (`price_outside_corridor`, 0007's trigger and createMatch). The seller used to learn
   that never: a take-or-pay commitment at list ($150 committed, $150 list) has a ceiling of $0,
   and a $120 ask went on the market as a $270 total next to a $150 list rate — on offer, and
   unbuyable. So Sell refuses it first, in the same word the match uses, and says the ceiling.
   Only the ceiling: a price below the floor is the price screen's to answer (it records the
   attempt and steps the red ladder, SEC2-008), never skipped by a refusal ahead of it. */
export function corridorPriceRefusal(price: DecimalLike, ceiling: DecimalLike): Refusal | null {
  return dec(price).gt(dec(ceiling)) ? { code: 'price_outside_corridor', detail: `above:${fixed(dec(ceiling), 10)}` } : null
}

export interface CorridorMovers {
  gap: Decimal
  /** 1 · a launch waiver: the floor without the seller fee, and whether it would open. */
  floorWithWaiver: Decimal
  waiverOpens: boolean
  /** 2 · a buyer with a higher list-rate equivalent: the list rate at which ceiling = floor. */
  listRateNeeded: Decimal
  /** 3 · a lower exit cost negotiated with the provider (take-or-pay only): the exit cost
   *  per unit at which the floor meets the ceiling; null for prepaid (nothing to exit). */
  exitCostNeeded: Decimal | null
}

/** 20 §5: "the gap — floor − ceiling, per unit — is shown to the seller as the number that
 *  would have to move: a launch waiver, a buyer with a higher list-rate equivalent, a lower
 *  exit cost negotiated with the provider." */
export function corridorMovers(f: CorridorFacts, r: CorridorView): CorridorMovers {
  const gap = r.floor.minus(r.ceiling)
  const floorWithWaiver = r.floor.minus(r.sellerFeePerUnit)
  let exitCostNeeded: Decimal | null = null
  if (f.structure === 'take_or_pay') {
    // floor = fee − min(committed − use, exit)  ⇒  floor = ceiling at exit = fee − ceiling
    const needed = r.sellerFeePerUnit.minus(r.ceiling)
    exitCostNeeded = needed.isNegative() ? ZERO : needed
  }
  return {
    gap: gap.isNegative() ? ZERO : gap,
    floorWithWaiver,
    waiverOpens: !floorWithWaiver.gt(r.ceiling),
    listRateNeeded: dec(f.listRate).plus(gap.isNegative() ? ZERO : gap),
    exitCostNeeded,
  }
}

/* ── step 6 · the stolen-inventory screen (ADR-02; 08 §2.4; integrity §5 choice 1) ───── */

/** integrity.md §5 choice 1: the screen reads the EFFECTIVE ALL-IN price to the buyer —
 *  the transfer price plus provider billing plus the buyer fee — because that is the number
 *  comparable to list or the index. */
export function screenedAllIn(transferPrice: DecimalLike, f: CorridorFacts): Decimal {
  const billing = f.structure === 'prepaid' ? ZERO : dec(f.committedRate)
  const buyerFee = dec(f.fees.buyerRate).times(dec(f.committedRate))
  return effectiveAllIn(transferPrice, billing, buyerFee)
}

export function screenFor(transferPrice: DecimalLike, f: CorridorFacts, comparator: ScreenComparator): ScreenResult & { allIn: Decimal } {
  const allIn = screenedAllIn(transferPrice, f)
  return { ...screen(allIn, comparator, f.committedRate), allIn }
}

/** What `listing.screen_basis` and `compliance.screen_attempt.screen_basis` store for one
 *  screen: the domain's basis with every Decimal as a string, the price and the all-in that were
 *  screened, the settlement currency, the red reason, the index series and the FX row. The match
 *  re-reads `comparatorKind`, `comparatorValue`, `comparatorRef` and `observedAt` from it
 *  (lib/actions/transfers/core/screen.ts), so the wizard and the ask update write one shape
 *  (SEC2-037). */
export function screenBasisRecord(
  s: ScreenResult & { allIn: Decimal },
  price: DecimalLike,
  settlementCurrency: string,
  pick: { seriesCode: string | null; fxRateId: string | null },
): Record<string, string | boolean | null> {
  const base = Object.fromEntries(
    Object.entries(s.screenBasis).map(([k, v]) => [k, typeof v === 'object' && v !== null ? v.toString() : (v as string | boolean | null)]),
  )
  return {
    ...base,
    screenedPrice: fixed(dec(price), 10),
    screenedAllIn: fixed(s.allIn, 10),
    settlementCurrency: settlementCurrency.trim(),
    reasonCode: s.reasonCode ?? null,
    seriesCode: pick.seriesCode,
    fxRateId: pick.fxRateId,
  }
}

/* ── step 7 · the consent precheck (20 §3; 19 §5; 19 R2) ─────────────────────────────── */

export interface PrecheckInput {
  today: IsoDate
  expiresOn: IsoDate
  refusedInWriting: boolean
  consentCycleDaysP50: number | null
  authorityKnown: boolean
}

export interface PrecheckResult {
  transferBy: IsoDate
  remainingDays: number
  /** Whether the 120-day working rule was applied (no measured consent cycle). */
  workingRuleApplied: boolean
  refusal: Refusal | null
}

/** `transfer_by = expires_on − consent_cycle_days_p50` (20 §2, §3). Until the cycle is
 *  measured the 120-day working rule is the only cycle budget the corpus gives, so it is
 *  what `transfer_by` is computed from — a listing is never left without an expiry. */
export function precheck(i: PrecheckInput): PrecheckResult {
  const remainingDays = diffDays(i.today, i.expiresOn)
  const workingRuleApplied = i.consentCycleDaysP50 === null
  const cycle = i.consentCycleDaysP50 ?? MIN_REMAINING_DAYS
  const transferBy = addDaysToDate(i.expiresOn, -cycle)
  let refusal: Refusal | null = null
  if (i.refusedInWriting) refusal = { code: 'class_refused_in_writing' }
  else if (!minRemainingDaysRule(i.expiresOn, i.today, !workingRuleApplied).passed) refusal = { code: 'under_120_days', detail: String(remainingDays) }
  else if (!i.authorityKnown) refusal = { code: 'authority_unknown' }
  return { transferBy, remainingDays, workingRuleApplied, refusal }
}

/* ── the forward-date tripwire (20 §10; Invariant 4) ─────────────────────────────────── */

/** "Any request to list a slice for delivery at a future date. The answer today is no."
 *  A date after today is the request; today (or nothing) is the only basis there is. */
export function isForwardDeliveryRequest(requestedOn: string | null | undefined, today: IsoDate): boolean {
  if (!requestedOn) return false
  return diffDays(today, requestedOn) > 0
}

/* ── the listing's exits (20 §2 "two rules"; 20 §3 table of exits) ───────────────────── */

export type ExitMoney = 'nothing_collected' | 'free' | 'seller_pays_buyer_costs' | 'refund_in_full_no_fee' | 'no_fee' | 'buyer_refunded_seller_no_fee'

export interface LegalExit {
  kind: 'listing' | 'slice'
  to: string
  money: ExitMoney
  /** Whether the SELLER can take this exit from this page. Every other legal exit is shown
   *  with its money consequence and its owner, not as a button. */
  sellerAction: boolean
}

const EXIT_MONEY: Record<string, ExitMoney> = {
  'listing:rejected': 'nothing_collected',
  'listing:withdrawn': 'free',
  'listing:expired': 'nothing_collected',
  'slice:withdrawn': 'seller_pays_buyer_costs',
  'slice:expired': 'refund_in_full_no_fee',
  'slice:refused': 'no_fee',
  'slice:failed_execution': 'buyer_refunded_seller_no_fee',
  'slice:refunded': 'buyer_refunded_seller_no_fee',
}

/** Only the exits `domain/lifecycle` allows from the current state — nothing else is shown. */
export function legalExits(listingState: ListingState, slice: { state: SliceState } | null): LegalExit[] {
  const out: LegalExit[] = []
  if (slice) {
    for (const t of nextStates(SLICE_TRANSITIONS, slice.state)) {
      if (t.kind !== 'exit') continue
      out.push({ kind: 'slice', to: t.to, money: EXIT_MONEY[`slice:${t.to}`] ?? 'no_fee', sellerAction: t.to === 'withdrawn' })
    }
    return out
  }
  for (const t of nextStates(LISTING_TRANSITIONS, listingState)) {
    if (t.kind !== 'exit') continue
    out.push({ kind: 'listing', to: t.to, money: EXIT_MONEY[`listing:${t.to}`] ?? 'nothing_collected', sellerAction: t.to === 'withdrawn' })
  }
  return out
}

/** The slice states after which nothing can be undone (20 §3). */
export const FINAL_SLICE_STATES: readonly SliceState[] = ['executed', 'settled', 'printed']

export type WithdrawPlan =
  | { kind: 'free' }
  | { kind: 'buyer_costs'; sliceId: string }
  | { kind: 'refused'; code: 'no_exit_from_state' | 'transition_refused' }

/** 20 §2: an unmatched listing is withdrawn free; a matched one only by paying the buyer's
 *  documented costs; an executed slice is final. Anything between (consent requested,
 *  consented) has no seller exit in the table at all. A draft at `intake` is discarded free
 *  (SECURITY-R2 SEC2-038); an offer on its way from there to `listed` has no seller exit. */
export function withdrawPlan(listingState: ListingState, slice: { id: string; state: SliceState } | null): WithdrawPlan {
  if (slice) {
    if (FINAL_SLICE_STATES.includes(slice.state)) return { kind: 'refused', code: 'no_exit_from_state' }
    if (slice.state === 'matched') return { kind: 'buyer_costs', sliceId: slice.id }
    return { kind: 'refused', code: 'transition_refused' }
  }
  return listingState === 'listed' || listingState === 'intake' ? { kind: 'free' } : { kind: 'refused', code: 'transition_refused' }
}

/* ── Mode 3 ask, Mode 2 quote (20 §2, §4) ────────────────────────────────────────────── */

export function askRefusal(priceMode: PriceMode, state: ListingState): Refusal | null {
  if (priceMode !== 'posted') return { code: 'ask_requires_posted' }
  if (state !== 'listed') return { code: 'listing_not_listed' }
  return null
}

export interface QuoteFacts {
  nowIso: string
  deadlineAt: string
  rfqState: string
  rfqInstrument: InstrumentKind
  units: DecimalLike
  /** The seller's listed slice on the same instrument, or null. */
  slice: { instrument: InstrumentKind; unitsAvailable: string; state: ListingState } | null
}

export function quoteRefusal(q: QuoteFacts): Refusal | null {
  if (q.rfqState !== 'open') return { code: 'rfq_not_open' }
  if (!(q.nowIso < q.deadlineAt)) return { code: 'quote_after_deadline' }
  if (!q.slice || q.slice.instrument !== q.rfqInstrument || q.slice.state !== 'listed') return { code: 'quote_not_my_instrument' }
  const units = dec(q.units)
  if (!units.isPositive() || units.isZero()) return { code: 'units_not_positive' }
  if (units.gt(dec(q.slice.unitsAvailable))) return { code: 'quote_units_exceed', detail: fixed(dec(q.slice.unitsAvailable), 6) }
  return null
}

/* ── the wizard's progress (product.md §4: URL-addressable, server-validated) ─────────── */

export const WIZARD_STEPS = ['commitment', 'slice', 'declaration', 'attestation', 'corridor', 'screen', 'precheck', 'sign'] as const
export type WizardStep = (typeof WIZARD_STEPS)[number]

export interface DraftFacts {
  state: ListingState
  declared: boolean
  attestation: 'none' | 'ok' | 'needs_probe_receipt' | 'failed'
  corridorStatus: 'open' | 'empty' | null
  screenBand: 'green' | 'amber' | 'red' | null
  distressSigned: boolean
  transferBy: string | null
}

/** The steps a draft has completed. A step is complete only when everything before it is:
 *  a later row written out of order does not skip the reader past an unfinished step. */
export function completedSteps(d: DraftFacts | null): Set<WizardStep> {
  const done = new Set<WizardStep>()
  if (!d) return done
  done.add('commitment')
  done.add('slice')
  const chain: [WizardStep, boolean][] = [
    ['declaration', d.declared],
    ['attestation', d.attestation === 'ok'],
    ['corridor', d.corridorStatus === 'open'],
    ['screen', d.screenBand === 'green' || (d.screenBand === 'amber' && d.distressSigned)],
    ['precheck', d.transferBy !== null],
    ['sign', d.state !== 'intake'],
  ]
  for (const [step, ok] of chain) {
    if (!ok) break
    done.add(step)
  }
  return done
}

export function nextStep(d: DraftFacts | null): WizardStep {
  const done = completedSteps(d)
  return WIZARD_STEPS.find((s) => !done.has(s)) ?? 'sign'
}

/** May the reader open `step` now? Only a completed step or the first incomplete one. */
export function stepReachable(step: WizardStep, d: DraftFacts | null): boolean {
  const done = completedSteps(d)
  return done.has(step) || step === nextStep(d)
}

/* ── Sell in three screens (W2 R1, R19; BUILD-SPEC §3.4) ─────────────────────────────────
   The eight steps above are unchanged — they are the server's act order, and every action
   still re-validates the steps before it. The seller reads them as THREE screens, in the plan's
   C1 fallback order: 1 what you're selling + the source declaration (act 1) · 2 price and every
   check the platform runs · 3 the transfer terms (act 2). A screen is the screen of its first
   step, and the page is on the screen of the draft's first incomplete step. */

export const SELL_SCREENS = ['what', 'price', 'terms'] as const
export type SellScreen = (typeof SELL_SCREENS)[number]

/** Every wizard step belongs to exactly one screen. Legacy `?step=` values map through it. */
export const SCREEN_OF_STEP: Readonly<Record<WizardStep, SellScreen>> = {
  commitment: 'what',
  slice: 'what',
  declaration: 'what',
  attestation: 'price',
  corridor: 'price',
  screen: 'price',
  precheck: 'price',
  sign: 'terms',
}

/** The screen a draft is on: the one holding its first incomplete step. No draft → `what`. */
export function sellScreenOf(d: DraftFacts | null): SellScreen {
  return SCREEN_OF_STEP[nextStep(d)]
}

/** May the reader open screen `s` now? Any screen up to the draft's own; never one ahead. */
export function screenReachable(s: SellScreen, d: DraftFacts | null): boolean {
  return SELL_SCREENS.indexOf(s) <= SELL_SCREENS.indexOf(sellScreenOf(d))
}

/** `?step=` as a screen: a screen name, a legacy step name (through SCREEN_OF_STEP), or null. */
export function requestedScreen(step: string | null | undefined): SellScreen | null {
  if (!step) return null
  if ((SELL_SCREENS as readonly string[]).includes(step)) return step as SellScreen
  if ((WIZARD_STEPS as readonly string[]).includes(step)) return SCREEN_OF_STEP[step as WizardStep]
  return null
}

/** The screen the page shows: the one asked for when it is reachable, else the draft's own
 *  (a typed URL is clamped, never trusted). */
export function sellScreenFor(requested: SellScreen | null, d: DraftFacts | null): SellScreen {
  return requested && screenReachable(requested, d) ? requested : sellScreenOf(d)
}

/* SEC-024: how the capacity is paid for is the VERIFIED COMMITMENT's term, never the seller's
   choice at listing time. A take-or-pay commitment offered as prepaid would show buyers a
   provider bill of zero and lift the corridor's ceiling; so the structure is read from
   `register.commitment.economic_structure`, and where the intake left it unknown, from the
   commitment's verified kind (20 §2: "the commitment kind decides the default structure").
   The committed rate and its currency are the commitment's too (`createSlice`); all three are
   frozen on the listing at intake (0023 gives the seller no UPDATE on them). */
export function sellStructureOf(c: { economicStructure: EconomicStructure | null; kind: CommitmentKind }): EconomicStructure {
  return c.economicStructure ?? defaultEconomicStructure(c.kind)
}

/* ── the checklist Sell shows before any form (R5; BUILD-SPEC §3.4 screen 1) ─────────────
   One row per real server guard, in the order a seller fixes them: the organisation's
   standing first (`sellerRefusal`), then the commitment (`commitmentRefusal`), then what the
   provider and the corridor say. Each row is met or not; the page draws only the unmet rows
   (with their remedy or who can act), or one sentence when every row is met. */

/* `verified` and `evidenced` stay in the list (the Sell screens key a record on every row), but
   since 9 Oct 2026 `commitmentChecks` never draws `evidenced` and draws `verified` only for the
   terms a transfer reads — see there. */
export const CHECK_ROWS = [
  'seller_tier', 'finality', 'payout', 'not_suspended',
  'not_promotional', 'instrument', 'verified', 'evidenced', 'term_left', 'transferable', 'consent_person', 'committed_rate',
  'ownership', 'corridor',
] as const
export type CheckRow = (typeof CHECK_ROWS)[number]

/** Where a refusal that is not a checklist row is answered: at a field of the form, or at the
 *  top of the offer (`offer`: the draft itself, the session, a text not in force). */
export const CHECK_FIELDS = ['units', 'receipt', 'price', 'declaration', 'offer'] as const
export type CheckField = (typeof CHECK_FIELDS)[number]

export type CheckState = { row: CheckRow; met: boolean; detail?: string }

/** The organisation's four rows (`sellerRefusal`'s order). */
export function standingChecks(s: SellerStanding): CheckState[] {
  return [
    { row: 'seller_tier', met: s.tier === 'T2' || s.tier === 'T3' },
    { row: 'finality', met: s.finalitySigned },
    { row: 'payout', met: s.payoutTrusted },
    { row: 'not_suspended', met: !s.suspended },
  ]
}

/** The commitment's rows — each asked on its own, so every unmet one is named at once (the
 *  first of them is always `commitmentRefusal`'s answer). `transferable` and `consent_person`
 *  are asked only of a commitment that maps to an instrument.
 *
 *  Since 9 Oct 2026 (plan 3a) verification and the Order Form are not rows a sale waits on:
 *    · `verified` is drawn ONLY while a term a transfer reads is not entered (detail
 *      `termsPending`, its remedy the term flow) — the row keeps its name for the screens that
 *      key on it, and is absent otherwise;
 *    · `evidenced` is never drawn (the Order Form is optional; 0402);
 *    · `committed_rate` is unmet when the rate is missing, or — on an unverified commitment —
 *      outside the sanity band around the list rate (detail `outOfRange`, code
 *      `committed_rate_out_of_range`, remedy "Ask us to check"). */
export function commitmentChecks(c: CommitmentFacts, rule: InstrumentRuleFacts | null, today: IsoDate, authorityKnown: boolean): CheckState[] {
  const remaining = diffDays(today, c.endsOn)
  const term = remaining <= 0 ? { met: false, detail: 'ended' } : { met: minRemainingDaysRule(c.endsOn, today, (rule?.consentCycleDaysP50 ?? null) !== null).passed }
  const out: CheckState[] = [
    { row: 'not_promotional', met: !c.promotional },
    { row: 'instrument', met: rule !== null },
  ]
  if (sellTermsPending(c.termsPending).length > 0) out.push({ row: 'verified', met: false, detail: 'termsPending' })
  out.push({ row: 'term_left', ...term })
  if (rule) {
    out.push({ row: 'transferable', met: !rule.refusedInWriting })
    out.push({ row: 'consent_person', met: authorityKnown })
  }
  const sanity = rule ? rateSanityOf(c, rule.instrument) : null
  if (c.committedRate === null) out.push({ row: 'committed_rate', met: false })
  else if (sanity && !sanity.ok) out.push({ row: 'committed_rate', met: false, detail: 'outOfRange' })
  else out.push({ row: 'committed_rate', met: true })
  return out
}

/** Every refusal `declareProvenanceAction` can answer with (its guard's own codes aside). */
export const DECLARE_REFUSALS = [
  'personal_texts_pending', 'permission_denied', 'tier_required', 'finality_ack_missing', 'no_trusted_payout_account', 'seller_suspended',
  'commitment_not_found', 'promotional', 'instrument_unmapped', 'terms_not_entered', 'expired_commitment',
  'class_refused_in_writing', 'authority_unknown', 'under_120_days', 'committed_rate_missing', 'committed_rate_out_of_range',
  'units_not_positive', 'listing_cap_exceeded', 'below_min_lot',
  'listing_not_found', 'listing_not_draft', 'step_out_of_order', 'credit_broker',
] as const satisfies readonly MarketSellerRefusalCode[]

/** Every refusal `checkPriceAction` can answer with (its guard's own codes aside). */
export const PRICE_CHECK_REFUSALS = [
  'listing_not_found', 'listing_not_draft', 'step_out_of_order', 'commitment_not_found',
  'key_material_refused', 'probe_receipt_invalid', 'probe_receipt_required',
  'attestation_failed', 'listing_cap_exceeded', 'promotional',
  'reference_missing', 'corridor_empty', 'price_outside_corridor', 'stolen_inventory_red',
  'class_refused_in_writing', 'under_120_days', 'authority_unknown',
] as const satisfies readonly MarketSellerRefusalCode[]

/** Refusal code → the checklist row or the form field that answers it, in place. */
export const CHECK_ROW_OF: Readonly<Partial<Record<MarketSellerRefusalCode, CheckRow | CheckField>>> = {
  tier_required: 'seller_tier',
  finality_ack_missing: 'finality',
  no_trusted_payout_account: 'payout',
  seller_suspended: 'not_suspended',
  promotional: 'not_promotional',
  instrument_unmapped: 'instrument',
  // The `verified` row is drawn only while a term a transfer reads is not entered (9 Oct 2026).
  terms_not_entered: 'verified',
  expired_commitment: 'term_left',
  under_120_days: 'term_left',
  class_refused_in_writing: 'transferable',
  authority_unknown: 'consent_person',
  committed_rate_missing: 'committed_rate',
  committed_rate_out_of_range: 'committed_rate',
  attestation_failed: 'ownership',
  corridor_empty: 'corridor',
  reference_missing: 'corridor',
  units_not_positive: 'units',
  listing_cap_exceeded: 'units',
  below_min_lot: 'units',
  key_material_refused: 'receipt',
  probe_receipt_invalid: 'receipt',
  probe_receipt_required: 'receipt',
  stolen_inventory_red: 'price',
  price_outside_corridor: 'price',
  credit_broker: 'declaration',
  personal_texts_pending: 'offer',
  authority_review_pending: 'offer',
  permission_denied: 'offer',
  commitment_not_found: 'offer',
  listing_not_found: 'offer',
  listing_not_draft: 'offer',
  step_out_of_order: 'offer',
}

/** True for a form field (the refusal is drawn at it), false for a checklist row. */
export function isCheckField(v: CheckRow | CheckField): v is CheckField {
  return (CHECK_FIELDS as readonly string[]).includes(v)
}

/* ── the listing's days in state (the listings table column) ─────────────────────────── */

export function daysInState(enteredOn: IsoDate | null, today: IsoDate): number | null {
  return enteredOn === null ? null : Math.max(0, diffDays(enteredOn, today))
}

/* ── the amber hold's four business hours (08 §2.4) ──────────────────────────────────── */

/** 08 §2.4: "the amber band is held for a four-business-hour review". */
export const AMBER_REVIEW_BUSINESS_HOURS = 4

/** `from + hours` counted inside business hours (09:00–18:00 UTC on business days of the
 *  calendar). The corpus states the SLA in business hours and not the window; nine-to-six
 *  is `domain/clock`'s [EST] window, read in UTC in v0 (tenant-local is a later refinement). */
export function addBusinessHours(fromIso: string, hours: number, calendar: 'TR' | 'US'): string {
  let date = fromIso.slice(0, 10)
  let minute = parseInt(fromIso.slice(11, 13), 10) * 60 + parseInt(fromIso.slice(14, 16), 10)
  let left = hours * 60
  const open = BUSINESS_HOUR_START * 60
  const close = BUSINESS_HOUR_END * 60
  for (let guard = 0; guard < 60 && left > 0; guard++) {
    if (!isBusinessDay(date, calendar) || minute >= close) {
      date = addDaysToDate(date, 1)
      minute = open
      continue
    }
    if (minute < open) minute = open
    const take = Math.min(left, close - minute)
    minute += take
    left -= take
  }
  const hh = String(Math.floor(minute / 60)).padStart(2, '0')
  const mm = String(minute % 60).padStart(2, '0')
  return `${date}T${hh}:${mm}:00.000Z`
}

/* ── the probe receipt (08 §2.2; critic A1; Invariant 1) ─────────────────────────────── */

const KEY_SHAPES = /(sk-[A-Za-z0-9_-]{8,}|AKIA[0-9A-Z]{12,}|ASIA[0-9A-Z]{12,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9]{10,})/

/** A pasted receipt that contains anything shaped like a credential is refused whole: the
 *  app never holds a key, and a receipt carrying one is not a receipt. Returns the match so
 *  the caller can log its PREFIX (never the value). */
export function keyMaterialIn(text: string): string | null {
  const m = KEY_SHAPES.exec(text)
  return m ? m[1] : null
}

export interface ProbeHeadroom {
  limitTokens: string
  remainingTokens: string | null
  model: string | null
}

/** The published probe script writes the provider's rate-limit response as JSON. The
 *  receipt must carry `x-ratelimit-limit-tokens` (top level or under `headers`), which is the
 *  one number 08 §2.2 asks to be "consistent with the claimed reservation". */
export function parseProbeReceipt(text: string): ProbeHeadroom | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const top = parsed as Record<string, unknown>
  const headers = (typeof top.headers === 'object' && top.headers !== null ? top.headers : top) as Record<string, unknown>
  const limit = headers['x-ratelimit-limit-tokens']
  if (typeof limit !== 'string' && typeof limit !== 'number') return null
  const limitStr = String(limit)
  if (!/^\d+(\.\d+)?$/.test(limitStr)) return null
  const remaining = headers['x-ratelimit-remaining-tokens']
  return {
    limitTokens: limitStr,
    remainingTokens: typeof remaining === 'string' || typeof remaining === 'number' ? String(remaining) : null,
    model: typeof top.model === 'string' ? top.model : null,
  }
}
