/* The seller side's decisions (lib/actions/market-seller/rules.ts), one REF path at a time.

   Pure TypeScript, no database: every rule a listing is refused or held on is a function
   of its inputs, and the Server Action writes exactly the code these functions return.
   Each `it` names the corpus sentence it pins. */
import { describe, expect, it } from 'vitest'

import * as rules from '@/lib/actions/market-seller/rules'
import { dec } from '@/domain/decimal'
import { REJECTED_REASON_CODES } from '@/domain/lifecycle'
import {
  MARKET_SELLER_REFUSALS,
  REJECTION_FOR,
  isMarketSellerRefusalCode,
  isTerminalRefusal,
  marketRefusalRule,
  rejectionReasonFor,
} from '@/lib/actions/market-seller/refusals'
import { fact } from '@/content/facts'
import {
  MIN_REMAINING_DAYS,
  addBusinessHours,
  committedRateCheck,
  rateSanityBounds,
  askRefusal,
  attestationVerdict,
  commitmentRefusal,
  completedSteps,
  corridorFor,
  corridorMovers,
  corridorPriceRefusal,
  daysInState,
  defaultEconomicStructure,
  fallbackRemaining,
  instrumentFor,
  isForwardDeliveryRequest,
  isWeakInstrument,
  keyMaterialIn,
  legalExits,
  listingCap,
  nextStep,
  SCREEN_OF_STEP,
  SELL_SCREENS,
  WIZARD_STEPS,
  parseProbeReceipt,
  precheck,
  requestedScreen,
  screenReachable,
  sellScreenFor,
  sellScreenOf,
  sellStructureOf,
  quoteRefusal,
  retainUntil,
  routeDeclaration,
  screenBasisRecord,
  screenFor,
  settlementFor,
  sliceRefusal,
  stepReachable,
  withdrawPlan,
  type CommitmentFacts,
  type CorridorFacts,
  type DeclarationAnswers,
  type DraftFacts,
  type InstrumentRuleFacts,
} from '@/lib/actions/market-seller/rules'
import { fixed } from '@/lib/queries/market-seller/fixed'

const TODAY = '2026-09-14' // CLOCK_EPOCH's date

const RULE: InstrumentRuleFacts = {
  instrument: 'azure_ptu',
  refusedInWriting: false,
  consentCycleDaysP50: null,
  priceMode: 'desk',
  minLot: '1',
  divisible: false,
  buyerGuarantee: false,
  unit: 'ptu_month',
}

const COMMITMENT: CommitmentFacts = { promotional: false, dataQuality: 'verified', endsOn: '2027-06-30', committedRate: '100', sourceDocumentId: 'doc-order-form' }

describe('step 1 · which commitments can be listed (20 §2, §3; 08 R2; 19 R1)', () => {
  it('a verified commitment with ≥120 days left and a committed rate is listable', () => {
    expect(commitmentRefusal(COMMITMENT, RULE, TODAY)).toBeNull()
  })

  it('promotional, startup, trial and grant credits are never listable — and that is said first', () => {
    expect(commitmentRefusal({ ...COMMITMENT, promotional: true, dataQuality: 'unverified' }, null, TODAY)?.code).toBe('promotional')
  })

  it('a commitment that maps to none of the six instruments is refused', () => {
    expect(commitmentRefusal(COMMITMENT, null, TODAY)?.code).toBe('instrument_unmapped')
  })

  it('plan 3a (founder, 9 Oct 2026): an unverified commitment is listable — verification is not asked', () => {
    expect(commitmentRefusal({ ...COMMITMENT, dataQuality: 'unverified' }, RULE, TODAY)).toBeNull()
    expect(commitmentRefusal({ ...COMMITMENT, dataQuality: 'unverified', listRate: '110' }, RULE, TODAY)).toBeNull()
  })

  it('B1-S N-2, narrowed 9 Oct 2026: only the terms a transfer reads are refused when not entered', () => {
    expect(commitmentRefusal({ ...COMMITMENT, dataQuality: 'unverified', termsPending: ['model_locked'] }, RULE, TODAY)).toEqual({ code: 'terms_not_entered', detail: 'model_locked' })
    expect(commitmentRefusal({ ...COMMITMENT, termsPending: ['termination_fee', 'committed_rate', 'model_locked'] }, RULE, TODAY)).toEqual({ code: 'terms_not_entered', detail: 'committed_rate,model_locked' })
    expect(commitmentRefusal({ ...COMMITMENT, promotional: true, termsPending: ['model_locked'] }, RULE, TODAY)?.code).toBe('promotional')
    expect(commitmentRefusal({ ...COMMITMENT, termsPending: ['model_locked'] }, null, TODAY)?.code).toBe('instrument_unmapped')
    // Every other term is an optional detail: it stops nothing.
    expect(commitmentRefusal({ ...COMMITMENT, dataQuality: 'unverified', termsPending: ['termination_fee', 'region', 'data_class', 'rollover'] }, RULE, TODAY)).toBeNull()
    expect(commitmentRefusal({ ...COMMITMENT, termsPending: [] }, RULE, TODAY)).toBeNull()
  })

  it('an expired commitment has nothing left to transfer', () => {
    expect(commitmentRefusal({ ...COMMITMENT, endsOn: TODAY }, RULE, TODAY)?.code).toBe('expired_commitment')
  })

  it('a class refused in writing (Bedrock) is refused before the 120-day rule', () => {
    expect(commitmentRefusal({ ...COMMITMENT, endsOn: '2026-10-01' }, { ...RULE, instrument: 'bedrock_pt', refusedInWriting: true }, TODAY)?.code).toBe('class_refused_in_writing')
  })

  it('the 120-day working rule: exactly 120 days passes, 119 is refused with the remaining days', () => {
    expect(MIN_REMAINING_DAYS).toBe(120)
    expect(commitmentRefusal({ ...COMMITMENT, endsOn: '2027-01-12' }, RULE, TODAY)).toBeNull()
    const r = commitmentRefusal({ ...COMMITMENT, endsOn: '2027-01-11' }, RULE, TODAY)
    expect(r).toEqual({ code: 'under_120_days', detail: '119' })
  })

  it('the 120-day rule is waived once the consent cycle is measured', () => {
    expect(commitmentRefusal({ ...COMMITMENT, endsOn: '2026-11-01' }, { ...RULE, consentCycleDaysP50: 30 }, TODAY)).toBeNull()
  })

  it('no committed rate recorded at intake means no floor (ADR-14)', () => {
    expect(commitmentRefusal({ ...COMMITMENT, committedRate: null }, RULE, TODAY)?.code).toBe('committed_rate_missing')
  })

  it('instrument and economic structure come from the provider and the commitment kind', () => {
    expect(instrumentFor('azure_foundry')).toBe('azure_ptu')
    expect(instrumentFor('openai')).toBe('openai_gc')
    expect(instrumentFor('aws_bedrock')).toBe('bedrock_pt')
    expect(defaultEconomicStructure('prepaid_credit')).toBe('prepaid')
    expect(defaultEconomicStructure('ptu_reservation' as never)).toBe('take_or_pay')
  })
})

describe('step 2 · the listing cap and the lot (08 §2.3; 20 §2)', () => {
  it('listed ≤ attested − already-listed − delivered, never below zero', () => {
    expect(listingCap('1000', '100', '16').toString()).toBe('884')
    expect(listingCap('100', '80', '40').toString()).toBe('0')
  })

  it('a slice above the cap is refused with the cap as the detail', () => {
    expect(sliceRefusal({ units: '885', cap: '884', minLot: '1' })).toEqual({ code: 'listing_cap_exceeded', detail: '884.000000' })
    expect(sliceRefusal({ units: '884', cap: '884', minLot: '1' })).toBeNull()
  })

  it('zero or negative units are refused', () => {
    expect(sliceRefusal({ units: '0', cap: '10', minLot: null })?.code).toBe('units_not_positive')
  })

  it("below the provider's minimum increment, or not a multiple of it, is refused", () => {
    expect(sliceRefusal({ units: '4', cap: '100', minLot: '5' })?.code).toBe('below_min_lot')
    expect(sliceRefusal({ units: '12', cap: '100', minLot: '5' })?.code).toBe('below_min_lot')
    expect(sliceRefusal({ units: '15', cap: '100', minLot: '5' })).toBeNull()
  })

  it('pair, currency and book move together (Invariant 7)', () => {
    expect(settlementFor('TR', true)).toEqual({ settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR', book: 'try_domestic' })
    expect(settlementFor('TR', false).book).toBe('usd_cross_border')
    expect(settlementFor('US', true)).toEqual({ settlementCurrency: 'USD', jurisdictionPair: 'US-XX', book: 'usd_cross_border' })
  })
})

describe('the mock provider\'s record of an unarmed commitment (round 3, Part 4c; 1203)', () => {
  it('a dollar instrument has its whole amount left', () => {
    expect(fallbackRemaining({ instrument: 'openai_gc', amount: '300000.000000', committedRate: null })?.toString()).toBe('300000')
    expect(fallbackRemaining({ instrument: 'anthropic_pt', amount: '125000.5', committedRate: '1' })?.toString()).toBe('125000.5')
  })

  it('a unit instrument has the whole units its amount bought at the committed rate (floored)', () => {
    expect(fallbackRemaining({ instrument: 'azure_ptu', amount: '150000', committedRate: '150' })?.toString()).toBe('1000')
    expect(fallbackRemaining({ instrument: 'vertex_gsu', amount: '1000', committedRate: '130' })?.toString()).toBe('7')
    expect(fallbackRemaining({ instrument: 'neocloud_top', amount: '99.99', committedRate: '2.5' })?.toString()).toBe('39')
  })

  it('nothing to divide by, or no instrument, is null — the cap stays 0', () => {
    expect(fallbackRemaining({ instrument: 'azure_ptu', amount: '150000', committedRate: null })).toBeNull()
    expect(fallbackRemaining({ instrument: 'azure_ptu', amount: '150000', committedRate: '0' })).toBeNull()
    expect(fallbackRemaining({ instrument: null, amount: '150000', committedRate: '150' })).toBeNull()
  })

  it('never negative', () => {
    expect(fallbackRemaining({ instrument: 'openai_gc', amount: '-5', committedRate: null })?.toString()).toBe('0')
    expect(fallbackRemaining({ instrument: 'azure_ptu', amount: '-500', committedRate: '150' })?.toString()).toBe('0')
  })

  it('feeds the listing cap like an armed attestation would', () => {
    const remaining = fallbackRemaining({ instrument: 'azure_ptu', amount: '150000', committedRate: '150' })
    expect(listingCap(remaining ?? '0', '100', '16').toString()).toBe('884')
  })
})

describe('step 3 · the source-of-inventory declaration (08 §2.3)', () => {
  const clean: DeclarationAnswers = {
    promotionalAny: false,
    grantedAny: false,
    thirdPartyAcquired: false,
    fromCreditBroker: false,
    noDispute: true,
    agreementPermitsDelivery: true,
    notEncumbered: true,
  }

  it('a clean declaration clears', () => {
    expect(routeDeclaration(clean)).toEqual({ kind: 'clear' })
  })

  it('a credit broker is an automatic rejection, even alongside other answers', () => {
    expect(routeDeclaration({ ...clean, fromCreditBroker: true, promotionalAny: true })).toEqual({ kind: 'reject', code: 'credit_broker' })
  })

  it('promotional or granted credits are R2 rejections', () => {
    expect(routeDeclaration({ ...clean, promotionalAny: true })).toEqual({ kind: 'reject', code: 'promotional' })
    expect(routeDeclaration({ ...clean, grantedAny: true })).toEqual({ kind: 'reject', code: 'promotional' })
  })

  it('any other "yes" (or a "no" to an affirmation) routes to manual review with every reason', () => {
    const r = routeDeclaration({ ...clean, thirdPartyAcquired: true, notEncumbered: false })
    expect(r).toEqual({ kind: 'manual_review', reasons: ['third_party_acquired', 'encumbered_elsewhere'] })
  })

  it('the declaration is retained eight years (leap day handled without a Date)', () => {
    expect(retainUntil(TODAY)).toBe('2034-09-14')
    expect(retainUntil('2024-02-29')).toBe('2032-02-29')
    expect(retainUntil('2028-02-29', 1)).toBe('2029-02-28')
  })
})

describe('step 4 · attestation (08 §2.2, §2.5; Invariant 1)', () => {
  const ok = { status: 'active' as const, hardFail: false, strength: 'strong' as const, remaining: '1000' }

  it('a strong active poll with room for the slice attests', () => {
    expect(attestationVerdict(ok, '884', 'azure_ptu', false)).toEqual({ kind: 'ok', strength: 'strong' })
  })

  it('a hard fail or an inactive commitment rejects', () => {
    expect(attestationVerdict({ ...ok, hardFail: true }, '1', 'azure_ptu', false)).toMatchObject({ kind: 'refused', code: 'attestation_failed' })
    expect(attestationVerdict({ ...ok, status: 'exhausted' }, '1', 'azure_ptu', false)).toMatchObject({ kind: 'refused', code: 'attestation_failed', detail: 'exhausted' })
  })

  it('the provider reporting a promotional grant rejects as R2', () => {
    expect(attestationVerdict({ ...ok, status: 'promotional' }, '1', 'azure_ptu', false)).toMatchObject({ code: 'promotional' })
  })

  it('a slice larger than the attested remaining is the listing cap (A3)', () => {
    expect(attestationVerdict(ok, '1000.5', 'azure_ptu', false)).toEqual({ kind: 'refused', code: 'listing_cap_exceeded', detail: '1000.000000' })
  })

  it('weak instruments (OpenAI GC, Anthropic PT) need a probe receipt, then attest weak', () => {
    expect(isWeakInstrument('openai_gc')).toBe(true)
    expect(isWeakInstrument('azure_ptu')).toBe(false)
    const weak = { ...ok, strength: 'weak' as const }
    expect(attestationVerdict(weak, '10', 'openai_gc', false)).toEqual({ kind: 'needs_probe_receipt', strength: 'weak' })
    expect(attestationVerdict(weak, '10', 'openai_gc', true)).toEqual({ kind: 'ok', strength: 'weak' })
  })

  it('a pasted receipt carrying anything key-shaped is refused whole', () => {
    expect(keyMaterialIn('{"x-ratelimit-limit-tokens":"1","auth":"sk-proj-ABCDEFGHIJ"}')).toBe('sk-proj-ABCDEFGHIJ')
    expect(keyMaterialIn('{"x-ratelimit-limit-tokens":"1"}')).toBeNull()
  })

  it('a receipt is the rate-limit response: the token limit is required, top level or under headers', () => {
    expect(parseProbeReceipt('{"headers":{"x-ratelimit-limit-tokens":"2000000","x-ratelimit-remaining-tokens":1999000},"model":"gpt-5.6"}')).toEqual({
      limitTokens: '2000000',
      remainingTokens: '1999000',
      model: 'gpt-5.6',
    })
    expect(parseProbeReceipt('{"x-ratelimit-limit-tokens":150000}')?.limitTokens).toBe('150000')
    expect(parseProbeReceipt('not json')).toBeNull()
    expect(parseProbeReceipt('{"headers":{}}')).toBeNull()
    expect(parseProbeReceipt('{"x-ratelimit-limit-tokens":"lots"}')).toBeNull()
  })
})

const PREPAID: CorridorFacts = {
  structure: 'prepaid',
  listRate: '150',
  committedRate: '100',
  exitCostPerUnit: null,
  useValuePerUnit: '0',
  fees: { sellerRate: '0.10', buyerRate: '0' },
}

describe('step 5 · the corridor (20 §5; 20 §6; ADR-18)', () => {
  it('prepaid: ceiling = list, floor = seller fee; the corridor is open', () => {
    const r = corridorFor(PREPAID)
    expect(r.status).toBe('open')
    expect(r.ceiling.toString()).toBe('150')
    expect(r.floor.toString()).toBe('10')
    expect(r.netRecoveryAtCeiling.toString()).toBe('140')
    expect(r.allInAtCeiling.toString()).toBe('150')
  })

  it('take-or-pay with a cheap exit: the floor exceeds the ceiling — empty, with the gap', () => {
    const f: CorridorFacts = { ...PREPAID, structure: 'take_or_pay', committedRate: '150', exitCostPerUnit: '5' }
    const r = corridorFor(f)
    expect(r.status).toBe('empty')
    expect(r.ceiling.toString()).toBe('0')
    expect(r.floor.toString()).toBe('10')
    expect(r.gap?.toString()).toBe('10')
    expect(r.allInAtCeiling.toString()).toBe('150') // transfer 0 + billing 150 + buyer fee 0
  })

  it('the corridor is computed without the launch waiver; the waiver is the first mover, never an override', () => {
    const f: CorridorFacts = { ...PREPAID, structure: 'take_or_pay', committedRate: '150', exitCostPerUnit: '5' }
    const r = corridorFor(f)
    const m = corridorMovers(f, r)
    expect(m.gap.toString()).toBe('10')
    expect(m.floorWithWaiver.toString()).toBe('-5')
    expect(m.waiverOpens).toBe(true)
    expect(m.listRateNeeded.toString()).toBe('160')
    // at an exit cost of 15 the floor meets the ceiling: 15 − min(150, 15) = 0 = ceiling
    expect(m.exitCostNeeded?.toString()).toBe('15')
    expect(corridorFor({ ...f, exitCostPerUnit: m.exitCostNeeded!.toString() }).status).toBe('open')
  })

  it('a prepaid slice has no exit cost to negotiate', () => {
    expect(corridorMovers(PREPAID, corridorFor(PREPAID)).exitCostNeeded).toBeNull()
  })

  it('posted with the buyer guarantee: the buyer fee comes off the ceiling (8/2)', () => {
    const r = corridorFor({ ...PREPAID, fees: { sellerRate: '0.08', buyerRate: '0.02' } })
    expect(r.ceiling.toString()).toBe('148')
    expect(r.floor.toString()).toBe('8')
  })
})

describe('the price against the ceiling (20 §5; the transfer walk Z9, 10 Oct 2026)', () => {
  // Zeynep's commitment: reserved throughput, the structure "Not entered yet" so take-or-pay from
  // its kind, a committed rate of 150 at a list rate of 150, no forecast (use value 0), an 8% fee.
  const ZEYNEP: CorridorFacts = { ...PREPAID, structure: 'take_or_pay', committedRate: '150', fees: { sellerRate: '0.08', buyerRate: '0' } }

  it('reproduces the walk: corridor −138 to 0, and a 120 price is a 270 total against a 150 list rate', () => {
    expect(sellStructureOf({ economicStructure: null, kind: 'reserved_throughput' })).toBe('take_or_pay')
    const r = corridorFor(ZEYNEP)
    expect(r.status).toBe('open')
    expect(r.floor.toString()).toBe('-138')
    expect(r.ceiling.toString()).toBe('0')
    expect(r.providerBillingPerUnit.toString()).toBe('150')
    expect(rules.screenedAllIn('120', ZEYNEP).toString()).toBe('270')
  })

  it('a price above the ceiling is refused in the match\'s own word, with the ceiling as its detail', () => {
    const r = corridorFor(ZEYNEP)
    expect(corridorPriceRefusal('120', r.ceiling)).toEqual({ code: 'price_outside_corridor', detail: `above:${fixed('0', 10)}` })
    expect(corridorPriceRefusal('0.01', r.ceiling)?.code).toBe('price_outside_corridor')
  })

  it('at or below the ceiling nothing is refused here — a low price is the screen\'s to answer', () => {
    const r = corridorFor(ZEYNEP)
    expect(corridorPriceRefusal('0', r.ceiling)).toBeNull()
    expect(corridorPriceRefusal('-50', r.ceiling)).toBeNull()
    // Below the floor too: the screen records the attempt and steps the ladder (SEC2-008).
    expect(corridorPriceRefusal('-500', r.ceiling)).toBeNull()
    expect(corridorPriceRefusal('149.99', corridorFor(PREPAID).ceiling)).toBeNull()
    expect(corridorPriceRefusal('150.0000000001', corridorFor(PREPAID).ceiling)?.code).toBe('price_outside_corridor')
  })

  it('the refusal is answered at the price field, holds the draft (not terminal), and has a corpus rule', () => {
    expect(rules.CHECK_ROW_OF.price_outside_corridor).toBe('price')
    expect(rules.PRICE_CHECK_REFUSALS).toContain('price_outside_corridor')
    expect(isTerminalRefusal('price_outside_corridor')).toBe(false)
    expect(REJECTION_FOR.price_outside_corridor).toBeUndefined()
    expect(marketRefusalRule('price_outside_corridor')).toMatch(/20 §5/)
  })
})

describe('step 6 · the stolen-inventory screen (ADR-02; 08 §2.4)', () => {
  const list = { kind: 'list_rate_equivalent' as const, value: '150', ref: 'list-1', observedAt: '2026-08-27T00:00:00Z' }
  const index = { kind: 'index' as const, value: '100', ref: 'TE.azure_ptu.westeurope.D2.6-12m', observedAt: '2026-09-13T00:00:00Z' }

  it('list comparator: only the 60%-below floor — 0.40 is green, below it is red', () => {
    expect(screenFor('60', PREPAID, list).band).toBe('green')
    const red = screenFor('59', PREPAID, list)
    expect(red.band).toBe('red')
    expect(red.reasonCode).toBe('stolen_inventory_floor_list')
  })

  it('list comparator never holds amber (no series exists)', () => {
    expect(screenFor('90', PREPAID, list).band).toBe('green')
  })

  it("the second red limb: below 0.45 × the seller's own committed rate, on either comparator", () => {
    expect(screenFor('44', PREPAID, list).reasonCode).toBe('ratio_and_own_rate_floor')
    expect(screenFor('44.9', PREPAID, { ...index, value: '60' }).reasonCode).toBe('below_own_attested_rate')
  })

  it('index comparator: green ≥0.65, amber 0.45–0.65 (held), red <0.45', () => {
    expect(screenFor('65', PREPAID, index).band).toBe('green')
    const amber = screenFor('50', PREPAID, index)
    expect(amber.band).toBe('amber')
    expect(amber.requiresDistressAttestation).toBe(true)
    expect(amber.reviewDueHours).toBe(4)
    expect(screenFor('44.99', PREPAID, index).band).toBe('red')
  })

  it('the screened price is the all-in to the buyer: transfer + provider billing + buyer fee', () => {
    const top: CorridorFacts = { ...PREPAID, structure: 'take_or_pay', fees: { sellerRate: '0.08', buyerRate: '0.02' } }
    expect(screenFor('-40', top, list).allIn.toString()).toBe('62') // −40 + 100 + 2
  })

  it('SEC2-008: the red ladder is not counted here — 0910 steps it on the attempt row, “at least”, never “exactly”', () => {
    expect('redCounterCrossing' in rules).toBe(false)
  })

  it('SEC2-037: one stored shape for the wizard and the ask update — every Decimal a string, the price, the all-in, the series and the FX row', () => {
    const s = screenFor('50', PREPAID, index)
    const r = screenBasisRecord(s, '50', 'TRY ', { seriesCode: index.ref, fxRateId: 'fx-1' })
    // What the match re-reads (lib/actions/transfers/core/screen.ts `screenListingPrice`).
    expect(r).toMatchObject({ comparatorKind: 'index', comparatorValue: '100', comparatorRef: index.ref, observedAt: index.observedAt })
    expect(r).toMatchObject({ screenedPrice: '50.0000000000', screenedAllIn: '50.0000000000', settlementCurrency: 'TRY', seriesCode: index.ref, fxRateId: 'fx-1', reasonCode: 'distressed_hold' })
    expect(Object.values(r).every((v) => v === null || typeof v === 'string' || typeof v === 'boolean')).toBe(true)
    expect(screenBasisRecord(screenFor('59', PREPAID, list), '59', 'USD', { seriesCode: null, fxRateId: null }).reasonCode).toBe('stolen_inventory_floor_list')
  })

  it('the amber review is due four business hours later, skipping the night and the weekend', () => {
    expect(addBusinessHours('2026-09-14T09:00:00.000Z', 4, 'US')).toBe('2026-09-14T13:00:00.000Z')
    expect(addBusinessHours('2026-09-14T16:00:00.000Z', 4, 'US')).toBe('2026-09-15T11:00:00.000Z')
    // Friday 17:00 → Monday 12:00
    expect(addBusinessHours('2026-09-18T17:00:00.000Z', 4, 'US')).toBe('2026-09-21T12:00:00.000Z')
    // before opening counts from opening
    expect(addBusinessHours('2026-09-14T06:00:00.000Z', 4, 'TR')).toBe('2026-09-14T13:00:00.000Z')
  })
})

describe('step 7 · the consent precheck (20 §2, §3; 19 §5)', () => {
  const base = { today: TODAY, expiresOn: '2027-06-30', refusedInWriting: false, consentCycleDaysP50: null, authorityKnown: true }

  it('transfer_by = expires_on − the 120-day working budget until the cycle is measured', () => {
    const r = precheck(base)
    expect(r.refusal).toBeNull()
    expect(r.workingRuleApplied).toBe(true)
    expect(r.transferBy).toBe('2027-03-02')
  })

  it('transfer_by = expires_on − consent_cycle_days_p50 once measured', () => {
    expect(precheck({ ...base, consentCycleDaysP50: 45 }).transferBy).toBe('2027-05-16')
  })

  it('refused in writing → under 120 days → authority unknown, in that order', () => {
    expect(precheck({ ...base, refusedInWriting: true, authorityKnown: false }).refusal?.code).toBe('class_refused_in_writing')
    expect(precheck({ ...base, expiresOn: '2027-01-11', authorityKnown: false }).refusal).toEqual({ code: 'under_120_days', detail: '119' })
    expect(precheck({ ...base, authorityKnown: false }).refusal?.code).toBe('authority_unknown')
  })
})

describe('the forward-date tripwire (20 §10; Invariant 4)', () => {
  it('any date after today is a request for future delivery', () => {
    expect(isForwardDeliveryRequest('2026-09-15', TODAY)).toBe(true)
    expect(isForwardDeliveryRequest('2027-01-01', TODAY)).toBe(true)
  })

  it('today, a past date or no date is the immediate basis — nothing to refuse', () => {
    expect(isForwardDeliveryRequest(TODAY, TODAY)).toBe(false)
    expect(isForwardDeliveryRequest('2026-09-01', TODAY)).toBe(false)
    expect(isForwardDeliveryRequest('', TODAY)).toBe(false)
    expect(isForwardDeliveryRequest(null, TODAY)).toBe(false)
  })
})

describe('exits and withdraw costs (20 §2 two rules; 20 §3 table of exits)', () => {
  it('from listed with no slice: withdrawn (free, the seller’s) and expired (nothing collected)', () => {
    expect(legalExits('listed', null)).toEqual([
      { kind: 'listing', to: 'withdrawn', money: 'free', sellerAction: true },
      { kind: 'listing', to: 'expired', money: 'nothing_collected', sellerAction: false },
    ])
  })

  it('before listed, only rejected is legal and it is not the seller’s button', () => {
    expect(legalExits('consent_precheck', null)).toEqual([{ kind: 'listing', to: 'rejected', money: 'nothing_collected', sellerAction: false }])
  })

  it('from matched: withdraw carries the buyer’s documented costs; expiry refunds in full', () => {
    const exits = legalExits('listed', { state: 'matched' })
    expect(exits.map((e) => [e.to, e.money, e.sellerAction])).toEqual([
      ['withdrawn', 'seller_pays_buyer_costs', true],
      ['expired', 'refund_in_full_no_fee', false],
    ])
  })

  it('no exit after executed, settled or printed', () => {
    for (const s of ['executed', 'settled', 'printed'] as const) expect(legalExits('listed', { state: s })).toEqual([])
  })

  it('withdraw plan: free from listed, buyer costs from matched, refused mid-consent and after execution', () => {
    expect(withdrawPlan('listed', null)).toEqual({ kind: 'free' })
    expect(withdrawPlan('listed', { id: 's1', state: 'matched' })).toEqual({ kind: 'buyer_costs', sliceId: 's1' })
    expect(withdrawPlan('listed', { id: 's1', state: 'consent_requested' })).toEqual({ kind: 'refused', code: 'transition_refused' })
    expect(withdrawPlan('listed', { id: 's1', state: 'executed' })).toEqual({ kind: 'refused', code: 'no_exit_from_state' })
    expect(withdrawPlan('attested', null)).toEqual({ kind: 'refused', code: 'transition_refused' })
    // SEC2-038: a draft is discarded free (intake → withdrawn, 0607).
    expect(withdrawPlan('intake', null)).toEqual({ kind: 'free' })
  })
})

describe('Mode 3 ask and Mode 2 quote (20 §2, §4)', () => {
  it('an ask exists only in posted mode, and is editable only while listed', () => {
    expect(askRefusal('desk', 'listed')?.code).toBe('ask_requires_posted')
    expect(askRefusal('rfq', 'listed')?.code).toBe('ask_requires_posted')
    expect(askRefusal('posted', 'consent_precheck')?.code).toBe('listing_not_listed')
    expect(askRefusal('posted', 'listed')).toBeNull()
  })

  const q = {
    nowIso: '2026-09-14T09:00:00.000Z',
    deadlineAt: '2026-09-15T15:00:00.000Z',
    rfqState: 'open',
    rfqInstrument: 'openai_gc' as const,
    units: '100000',
    slice: { instrument: 'openai_gc' as const, unitsAvailable: '250000', state: 'listed' as const },
  }

  it('a quote from a matching listed slice before the deadline is accepted (negative prices included)', () => {
    expect(quoteRefusal(q)).toBeNull()
  })

  it('at or after the deadline is refused', () => {
    expect(quoteRefusal({ ...q, nowIso: q.deadlineAt })?.code).toBe('quote_after_deadline')
  })

  it('a closed request, a mismatched or unlisted slice, or too many units is refused', () => {
    expect(quoteRefusal({ ...q, rfqState: 'closed' })?.code).toBe('rfq_not_open')
    expect(quoteRefusal({ ...q, slice: null })?.code).toBe('quote_not_my_instrument')
    expect(quoteRefusal({ ...q, slice: { ...q.slice, instrument: 'azure_ptu' } })?.code).toBe('quote_not_my_instrument')
    expect(quoteRefusal({ ...q, slice: { ...q.slice, state: 'consent_precheck' } })?.code).toBe('quote_not_my_instrument')
    expect(quoteRefusal({ ...q, units: '250001' })).toEqual({ code: 'quote_units_exceed', detail: '250000.000000' })
  })
})

describe('the wizard’s progress (product.md §4)', () => {
  const draft: DraftFacts = { state: 'intake', declared: false, attestation: 'none', corridorStatus: null, screenBand: null, distressSigned: false, transferBy: null }

  it('no draft: the first step is the commitment', () => {
    expect(nextStep(null)).toBe('commitment')
    expect(stepReachable('slice', null)).toBe(false)
  })

  it('a later row does not skip an unfinished step', () => {
    const d = { ...draft, attestation: 'ok' as const, corridorStatus: 'open' as const }
    expect(nextStep(d)).toBe('declaration')
    expect(stepReachable('screen', d)).toBe(false)
  })

  it('amber completes the screen only once the distress attestation is signed', () => {
    const d = { ...draft, declared: true, attestation: 'ok' as const, corridorStatus: 'open' as const, screenBand: 'amber' as const }
    expect(nextStep(d)).toBe('screen')
    expect(nextStep({ ...d, distressSigned: true })).toBe('precheck')
  })

  it('an empty corridor stops the wizard at the corridor', () => {
    expect(completedSteps({ ...draft, declared: true, attestation: 'ok', corridorStatus: 'empty' }).has('corridor')).toBe(false)
  })

  it('days in state never goes negative', () => {
    expect(daysInState('2026-09-10', TODAY)).toBe(4)
    expect(daysInState(null, TODAY)).toBeNull()
    expect(daysInState('2026-09-20', TODAY)).toBe(0)
  })
})

describe('the refusal catalogue', () => {
  it('every code carries a corpus rule', () => {
    for (const code of Object.keys(MARKET_SELLER_REFUSALS) as (keyof typeof MARKET_SELLER_REFUSALS)[]) {
      expect(marketRefusalRule(code), code).toMatch(/§|ADR|Invariant|critic|integrity|product\.md|R\d/)
    }
    expect(isMarketSellerRefusalCode('corridor_empty')).toBe(true)
    expect(isMarketSellerRefusalCode('nope')).toBe(false)
  })

  it('every rejection maps onto a reason code the g_rejected guard accepts', () => {
    const accepted = new Set<string>(REJECTED_REASON_CODES)
    for (const reason of Object.values(REJECTION_FOR)) expect(accepted.has(reason!), reason).toBe(true)
    for (const code of ['credit_broker', 'promotional', 'class_refused_in_writing', 'under_120_days', 'attestation_failed', 'corridor_empty', 'stolen_inventory_red']) {
      expect(accepted.has(rejectionReasonFor(code)!), code).toBe(true)
    }
  })

  it('"not yet" holds, facts time cannot repair reject', () => {
    expect(isTerminalRefusal('corridor_empty')).toBe(true)
    expect(isTerminalRefusal('stolen_inventory_red')).toBe(true)
    expect(isTerminalRefusal('tier_required')).toBe(false)
    expect(isTerminalRefusal('screen_amber_held')).toBe(false)
    expect(isTerminalRefusal('attestation_stale')).toBe(false)
    expect(rejectionReasonFor('term_too_short')).toBe('under_120_days')
    expect(rejectionReasonFor('kyb_pending')).toBeNull()
  })
})

describe('fixed() — a Decimal as a column-scale string without float rounding', () => {
  it('pads, rounds half-even and never writes exponent notation', () => {
    expect(fixed('1.5', 6)).toBe('1.500000')
    expect(fixed(dec('0.000000001234'), 10)).toBe('0.0000000012')
    expect(fixed('2.5', 0)).toBe('2')
    expect(fixed('0.125', 2)).toBe('0.12')
    expect(fixed('-0.0000001', 6)).toBe('0.000000')
    expect(fixed('-12.3456789', 4)).toBe('-12.3457')
    expect(fixed('123456789012345.5', 6)).toBe('123456789012345.500000')
  })
})

describe('Sell in three screens (W2 R1, R19): the eight steps read as three', () => {
  const draft: DraftFacts = { state: 'intake', declared: false, attestation: 'none', corridorStatus: null, screenBand: null, distressSigned: false, transferBy: null }
  const declared: DraftFacts = { ...draft, declared: true }
  const prechecked: DraftFacts = { ...declared, attestation: 'ok', corridorStatus: 'open', screenBand: 'green', transferBy: '2027-03-02' }

  it('the step order is unchanged — the server acts are the same eight', () => {
    expect([...WIZARD_STEPS]).toEqual(['commitment', 'slice', 'declaration', 'attestation', 'corridor', 'screen', 'precheck', 'sign'])
  })

  it('SCREEN_OF_STEP is total, in order: what = commitment…declaration, price = attestation…precheck, terms = sign', () => {
    expect(Object.keys(SCREEN_OF_STEP).sort()).toEqual([...WIZARD_STEPS].sort())
    expect(WIZARD_STEPS.map((s) => SCREEN_OF_STEP[s])).toEqual(['what', 'what', 'what', 'price', 'price', 'price', 'price', 'terms'])
    // Monotone: a later step never belongs to an earlier screen.
    const idx = WIZARD_STEPS.map((s) => SELL_SCREENS.indexOf(SCREEN_OF_STEP[s]))
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
  })

  it('no draft → what; declared → price; precheck done → terms', () => {
    expect(sellScreenOf(null)).toBe('what')
    expect(sellScreenOf(draft)).toBe('what')
    expect(sellScreenOf(declared)).toBe('price')
    expect(sellScreenOf({ ...declared, attestation: 'ok', corridorStatus: 'open', screenBand: 'green' })).toBe('price')
    expect(sellScreenOf(prechecked)).toBe('terms')
  })

  it('amber completes the price only with the statement signed', () => {
    const amber = { ...prechecked, screenBand: 'amber' as const, transferBy: null }
    expect(sellScreenOf(amber)).toBe('price')
    expect(sellScreenOf({ ...amber, distressSigned: true })).toBe('price')
    expect(sellScreenOf({ ...amber, distressSigned: true, transferBy: '2027-03-02' })).toBe('terms')
    expect(sellScreenOf({ ...amber, transferBy: '2027-03-02' })).toBe('price')
  })

  it('terms is not reachable until the precheck has run; what always is', () => {
    expect(screenReachable('terms', declared)).toBe(false)
    expect(screenReachable('terms', { ...declared, attestation: 'ok', corridorStatus: 'open', screenBand: 'green' })).toBe(false)
    expect(screenReachable('terms', prechecked)).toBe(true)
    expect(screenReachable('price', draft)).toBe(false)
    expect(screenReachable('price', declared)).toBe(true)
    for (const d of [null, draft, declared, prechecked]) expect(screenReachable('what', d)).toBe(true)
  })

  it('a legacy ?step= maps to its screen; a typed URL is clamped to the furthest reachable screen', () => {
    expect(requestedScreen('declaration')).toBe('what')
    expect(requestedScreen('corridor')).toBe('price')
    expect(requestedScreen('sign')).toBe('terms')
    expect(requestedScreen('terms')).toBe('terms')
    expect(requestedScreen('nonsense')).toBeNull()
    expect(requestedScreen(undefined)).toBeNull()
    expect(sellScreenFor('terms', declared)).toBe('price')
    expect(sellScreenFor(requestedScreen('declaration'), declared)).toBe('what')
    expect(sellScreenFor(null, prechecked)).toBe('terms')
  })

  it('SEC-024: how it is paid is the verified commitment\'s term, and the kind decides it only where the term is unknown', () => {
    expect(sellStructureOf({ economicStructure: 'take_or_pay', kind: 'prepaid_credit' })).toBe('take_or_pay')
    expect(sellStructureOf({ economicStructure: 'prepaid', kind: 'reserved_throughput' })).toBe('prepaid')
    expect(sellStructureOf({ economicStructure: null, kind: 'prepaid_credit' })).toBe('prepaid')
    expect(sellStructureOf({ economicStructure: null, kind: 'reserved_throughput' })).toBe('take_or_pay')
  })

  it('plan 3a: no Order Form on file stops nothing (0402 took it out of g_attested)', () => {
    expect(commitmentRefusal({ ...COMMITMENT, sourceDocumentId: null }, RULE, TODAY)).toBeNull()
    expect(commitmentRefusal({ ...COMMITMENT, sourceDocumentId: null, dataQuality: 'entered' }, RULE, TODAY)).toBeNull()
    expect(commitmentRefusal({ ...COMMITMENT, sourceDocumentId: null, endsOn: '2026-09-01' }, RULE, TODAY)?.code).toBe('expired_commitment')
  })
})

describe('plan 3a · the automatic check of a committed rate (founder, 9 Oct 2026)', () => {
  it('the band is the two founder-input [EST] facts: a fifth of list to half again above it', () => {
    expect(fact('commitment.rate_sanity_floor')).toMatchObject({ value: '0.2', tag: 'EST', founderInput: true })
    expect(fact('commitment.rate_sanity_ceiling')).toMatchObject({ value: '1.5', tag: 'EST', founderInput: true })
    const b = rateSanityBounds('azure_ptu')
    expect(b.floor.toString()).toBe('0.2')
    expect(b.ceiling.toString()).toBe('1.5')
  })

  it('inside the band (bounds included) passes; outside names the bound', () => {
    expect(committedRateCheck('138', '150', 'azure_ptu')).toMatchObject({ ok: true })
    expect(committedRateCheck('30', '150', 'azure_ptu')).toMatchObject({ ok: true })
    expect(committedRateCheck('225', '150', 'azure_ptu')).toMatchObject({ ok: true })
    expect(committedRateCheck('29.99', '150', 'azure_ptu')).toMatchObject({ ok: false, bound: 'floor' })
    expect(committedRateCheck('225.01', '150', 'azure_ptu')).toMatchObject({ ok: false, bound: 'ceiling' })
    // A TRY figure typed against a USD list rate is the typo this check exists for.
    expect(committedRateCheck('6450', '150', 'azure_ptu')).toMatchObject({ ok: false, bound: 'ceiling' })
    expect(committedRateCheck('1', '0', 'openai_gc')).toEqual({ ok: false, ratio: null, bound: 'reference' })
  })

  it('commitmentRefusal: an unverified commitment out of band is refused, a verified one is not checked', () => {
    const unverified = { ...COMMITMENT, dataQuality: 'unverified' }
    expect(commitmentRefusal({ ...unverified, listRate: '1000' }, RULE, TODAY)).toEqual({ code: 'committed_rate_out_of_range', detail: 'floor' })
    expect(commitmentRefusal({ ...unverified, listRate: '50' }, RULE, TODAY)).toEqual({ code: 'committed_rate_out_of_range', detail: 'ceiling' })
    expect(commitmentRefusal({ ...COMMITMENT, listRate: '1000' }, RULE, TODAY)).toBeNull()
    // No list rate from the caller: not checked here (the corridor refuses reference_missing on its own).
    expect(commitmentRefusal({ ...unverified, listRate: null }, RULE, TODAY)).toBeNull()
    // The rate check is the LAST commitment rule: a short term is said first.
    expect(commitmentRefusal({ ...unverified, listRate: '1000', endsOn: '2027-01-11' }, RULE, TODAY)?.code).toBe('under_120_days')
  })

  it('the refusal has a rule, a checklist row, and a sentence in both locales', () => {
    expect(marketRefusalRule('committed_rate_out_of_range')).toMatch(/plan 3a/)
    expect(isMarketSellerRefusalCode('committed_rate_out_of_range')).toBe(true)
    expect(isMarketSellerRefusalCode('commitment_unevidenced')).toBe(false)
  })
})
