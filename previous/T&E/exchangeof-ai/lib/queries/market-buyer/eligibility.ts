/* Buyer eligibility (20 §7): T1 or above · a verified provider account · a verified
   payment method · the mirror-intermediation acknowledgement signed. Every buyer-side page
   in this package renders E0 with the missing step instead of a 403 (product.md §0;
   WAVE2-COMMON.md) — this module is what decides which step that is.

   "Verified provider tenant ref" (20 §7) has no dedicated column in `register.
   provider_account` (P1/A-register's table carries no `buyer_eligible` flag) — approximated
   here as "at least one non-revoked provider account", flagged in this package's report as
   a request to A-register. The mirror-intermediation acknowledgement is P2's generic
   `core.acknowledgement` (kind `mirror_intermediation_ban`, signed at `/onboarding/
   acknowledgements`); this module only reads it. */
import { buyerConcentration, nextQuarterStart, type BuyerQuarter } from '@/domain/concentration'
import { dec } from '@/domain/decimal'
import type { KybTier } from '@/domain/enums'
import type { TenantContext } from '@/lib/auth/session'
import { ndaVersionFor } from '@/lib/actions/market-buyer/constants'
import { corridorBasisOf } from '@/lib/actions/market-seller/rules'
import { settingsHref } from '@/lib/settings/sections'
import type { RoutedProcessor } from '@/lib/transfers/processor-route'
import { asMarketReader, one, raw, rows, toIso, type Tx } from './sql'

export type EligibilityStep = 'kyb_tier' | 'provider_account' | 'payment_method' | 'mirror_ack'

/* WHAT THE BUY SHEET STILL ASKS FOR (Round 3 · Stage 5, lane B). The "Before you buy" sheet is ONE
   submit (`buyAction`, lib/actions/market-buyer/buy.ts): the steps a buyer can take in it are drawn
   as short sections above the Buy button, and only the ones still missing. Two facts are NOT
   steps and stay BLOCKERS with their own fix links: Buy verification (`kyb_tier`) and the buyer's
   own provider account (`provider_account`) — an owner's or an admin's, never the buyer's in the
   sheet. `nda` is listed whenever the organisation has not accepted the agreement; an offer that
   bills the buyer nothing does not need it, so the sheet asks `buySheetSteps` with the offer's
   own `needsNda` (the row is redacted for this reader). */
export const SHEET_STEPS = ['payment_method', 'pledge', 'nda'] as const
export type SheetStep = (typeof SHEET_STEPS)[number]

export type PaymentMethodStatus = {
  id: string
  brand: string | null
  last4: string | null
  verifiedAt: string | null
  active: boolean
} | null

export type EligibilityStatus = {
  kybTier: KybTier
  kybTierOk: boolean
  hasProviderAccount: boolean
  paymentMethod: PaymentMethodStatus
  paymentMethodVerified: boolean
  /** Read for ONE offer's processor (SEAMS item 5): the only verified methods are held by the other processor — the
   *  sheet asks for one at this offer's, and the press refuses `payment_method_processor_mismatch`. Absent when no
   *  processor was named (Settings, the inbox, the Ask sheet). */
  paymentMethodElsewhere?: boolean
  mirrorAckSigned: boolean
  ndaAccepted: boolean
  eligible: boolean
  /** The first missing step, in the order the plan's guard checks them — what an E0 names. */
  missingStep: EligibilityStep | null
}

const KYB_ORDER: Record<KybTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }

/** `EligibilityStatus` with `sheetSteps`: the steps the Buy sheet can take in its one submit that
 *  are still missing, in the order the submit takes them — payment method → own-use pledge →
 *  confidentiality agreement. `nda` is listed whenever it is not accepted; `buySheetSteps` drops it
 *  for an offer that does not need it. (A separate type so the many readers that build an
 *  `EligibilityStatus` by hand need not name a list derived from the three booleans.) */
export type EligibilityWithSteps = EligibilityStatus & { sheetSteps: SheetStep[] }

/** `opts.processor`: the processor ONE offer's money routes through (lib/payments/doors.ts `offerRoute`), when the
 *  reader is buying that offer. A method is then read only if it can pay there — held by that processor, or recorded
 *  before Part 3 (`processor` NULL), the rule lib/actions/transfers/core/match.ts `payerMethodAt` and `resolvePayer`
 *  apply — so the sheet, the press and the match agree (Round 4 · Part 3, the SEAMS lane, item 5). Without it, any
 *  method counts, as before. */
export async function eligibilityFor(tx: Tx, ctx: TenantContext, opts: { processor?: RoutedProcessor | null } = {}): Promise<EligibilityWithSteps> {
  const processor = opts.processor ?? null
  const kybTierOk = KYB_ORDER[ctx.kybTier] >= KYB_ORDER.T1

  const providerAccount = await one<{ present: boolean }>(
    tx,
    raw`select exists (
          select 1 from register.provider_account pa
           where pa.tenant_id = ${ctx.tenantId}::uuid and pa.revoked_at is null
        ) as present`,
  )

  const pm = await one<{
    id: string
    brand: string | null
    last4: string | null
    verified_at: Date | string | null
    active: boolean
  }>(
    tx,
    // A VERIFIED method first, then the newest (Round 4 · Part 3, lane L3b): the match asks whether ANY verified
    // method is on file (lib/actions/transfers/core/match.ts), so a newer method the processor declined must not hide
    // an older verified one here — the two gates would disagree. With none verified, the newest says why.
    raw`select id::text, brand, last4::text as last4, verified_at, active
          from market.buyer_payment_method
         where tenant_id = ${ctx.tenantId}::uuid and active
           and (${processor}::text is null or processor is null or processor = ${processor})
         order by (verified_at is not null) desc, added_at desc, id desc limit 1`,
  )
  // A verified method at the OTHER processor only (read only for one offer's processor).
  const elsewhere =
    processor === null
      ? null
      : await one<{ present: boolean }>(
          tx,
          raw`select exists (
                select 1 from market.buyer_payment_method
                 where tenant_id = ${ctx.tenantId}::uuid and active and verified_at is not null
                   and processor is not null and processor <> ${processor}
              ) as present`,
        )

  const ack = await one<{ present: boolean }>(
    tx,
    raw`select exists (
          select 1 from core.acknowledgement a
           where a.tenant_id = ${ctx.tenantId}::uuid and a.kind = 'mirror_intermediation_ban'
        ) as present`,
  )

  // The NDA has one representation (wave-3 decision, ADR-04 read with 20 §2): a row at
  // the version in force for the account's kind (`ndaVersionFor`: `nda-v1`, or
  // `nda-v1-personal` for a personal account — Round 4 · Part 2). `market.listing.
  // buyer_nda_accepted_at` and any `core.document(kind='buyer_nda')` are never consulted — see
  // lib/actions/transfers/core/match.ts's buyerEligibility, which this mirrors for the page gate.
  const nda = await one<{ present: boolean }>(
    tx,
    raw`select exists (
          select 1 from market.buyer_nda_acceptance n
           where n.tenant_id = ${ctx.tenantId}::uuid and n.version = ${ndaVersionFor(ctx.accountKind)}
        ) as present`,
  )

  const paymentMethod: PaymentMethodStatus = pm
    ? { id: pm.id, brand: pm.brand, last4: pm.last4, verifiedAt: toIso(pm.verified_at), active: pm.active }
    : null
  const paymentMethodVerified = paymentMethod !== null && paymentMethod.verifiedAt !== null

  const hasProviderAccount = providerAccount?.present === true
  const mirrorAckSigned = ack?.present === true
  const ndaAccepted = nda?.present === true

  let missingStep: EligibilityStep | null = null
  if (!kybTierOk) missingStep = 'kyb_tier'
  else if (!hasProviderAccount) missingStep = 'provider_account'
  else if (!paymentMethodVerified) missingStep = 'payment_method'
  else if (!mirrorAckSigned) missingStep = 'mirror_ack'

  return {
    kybTier: ctx.kybTier,
    kybTierOk,
    hasProviderAccount,
    paymentMethod,
    paymentMethodVerified,
    ...(processor !== null ? { paymentMethodElsewhere: !paymentMethodVerified && elsewhere?.present === true } : {}),
    mirrorAckSigned,
    ndaAccepted,
    sheetSteps: sheetStepsOf({ paymentMethodVerified, mirrorAckSigned, ndaAccepted }),
    eligible: missingStep === null,
    missingStep,
  }
}

/** The missing sheet steps, in the submit's order. Pure. */
export function sheetStepsOf(e: Pick<EligibilityStatus, 'paymentMethodVerified' | 'mirrorAckSigned' | 'ndaAccepted'>): SheetStep[] {
  const out: SheetStep[] = []
  if (!e.paymentMethodVerified) out.push('payment_method')
  if (!e.mirrorAckSigned) out.push('pledge')
  if (!e.ndaAccepted) out.push('nda')
  return out
}

/** The steps the Buy sheet draws for ONE offer: `sheetSteps`, without the agreement when the offer
 *  does not need it (it bills the buyer nothing, so nothing on it is redacted). Pure. */
export function buySheetSteps(e: Pick<EligibilityStatus, 'paymentMethodVerified' | 'mirrorAckSigned' | 'ndaAccepted'>, opts: { needsNda: boolean }): SheetStep[] {
  return sheetStepsOf(e).filter((s) => s !== 'nda' || opts.needsNda)
}

/** What the Buy sheet's one button says (walk loop 2, E5: "the button says what it does"). The
 *  press takes every missing step and then buys, so while it still signs something — the own-use
 *  pledge or the confidentiality agreement — it reads "Agree and buy"; otherwise "Buy". A card
 *  alone is not an agreement: it reads "Buy". Pure. */
export type BuyButton = 'agree_and_buy' | 'buy'
export function buyButtonOf(steps: readonly SheetStep[]): BuyButton {
  return steps.some((s) => s === 'pledge' || s === 'nda') ? 'agree_and_buy' : 'buy'
}

/* WHAT BOUNDS THIS BUY, SAID BEFORE THE PRESS (walk loop 3, Round 3).

   CONCENTRATION. 08 §2.1: no buyer takes more than 20% of an instrument's calendar quarter. The
   match refuses `buyer_concentration` under its lock (lib/actions/transfers/core/match.ts); the
   sheet used to draw a live Buy over it, and the buyer met the rule only after pressing. The
   sheet now asks the SAME question first — the same quarter read (`buyerQuarterOf`, which the
   match calls too) and the same arithmetic (domain/concentration `buyerConcentration`) — for the
   smallest slice the buyer could take (`smallestLift`). Refused even then, the step is a blocker:
   one sentence with the day the quarter turns, and no button. A larger slice that would cross the
   cap is still refused by the match, which stays the guard.

   THE CEILING. Before the confidentiality agreement the total per unit is withheld (R6), but the
   corridor bounds it: its ceiling is list − billing − fee, so ask + billing + fee is never above
   the list rate the corridor was computed on. That rate is public; it is read from the listing's
   own corridor basis (`facts.listRate`, in the settlement currency), and only it leaves this
   module — never the basis, which carries the committed rate. */

/** The units already matched (and not released) in the calendar quarter of `today` on one
 *  instrument rule's STABLE key (provider:instrument:region:data_class — SEC-041 closes and
 *  re-inserts a rule row on a mode change, so the id would split a quarter): every buyer's, this
 *  buyer's, and the number of slices. The ONE copy of the read — the match calls it under its
 *  advisory lock, the Buy sheet before the press. */
export async function buyerQuarterOf(tx: Tx, q: { ruleKey: string; tenantId: string; today: string }): Promise<BuyerQuarter> {
  const found = await one<{ total: string; mine: string; n: number }>(
    tx,
    raw`select coalesce(sum(s.units), 0)::text as total,
               coalesce(sum(s.units) filter (where s.buyer_tenant_id = ${q.tenantId}::uuid), 0)::text as mine,
               count(*)::int as n
          from market.slice s
          join market.listing l2 on l2.id = s.listing_id
          join market.instrument_rule r2 on r2.id = l2.instrument_rule_id
         where concat_ws(':', r2.provider::text, r2.instrument::text, r2.region, r2.data_class) = ${q.ruleKey}
           and s.released_at is null
           and date_trunc('quarter', s.matched_at) = date_trunc('quarter', ${q.today}::date::timestamptz)`,
  )
  return { quarterUnits: found?.total ?? '0', buyerUnits: found?.mine ?? '0', slices: found?.n ?? 0 }
}

/** The finest units a buy can name: the door reads six decimal places (lib/fmt/total.ts). */
const FINEST_UNITS = '0.000001'

/** The smallest slice this buyer could take of an offer: an indivisible offer is bought whole; a
 *  divisible one down to its minimum lot (or all that is left, when less than the lot remains —
 *  SEC-067), else the finest units the door reads. Pure. */
export function smallestLift(o: { divisible: boolean; unitsAvailable: string; minLot: string | null }): string {
  if (!o.divisible) return o.unitsAvailable
  if (o.minLot === null) return FINEST_UNITS
  return dec(o.minLot).lt(dec(o.unitsAvailable)) ? o.minLot : o.unitsAvailable
}

export type BuyLimits = {
  /** Even the smallest slice would be refused `buyer_concentration`: the sheet says so, with
   *  `buyAgainOn`, and draws no Buy. */
  concentrated: boolean
  /** `YYYY-MM-DD`: the first day of the next calendar quarter, when the share is counted afresh. */
  buyAgainOn: string
  /** The list rate per unit the offer's corridor was computed on, in the settlement currency — the
   *  bound on the total per unit while the agreement withholds it. Null without a stored basis. */
  listRate: string | null
}

/** What bounds THIS buyer's purchase of ONE listed offer, read before the sheet draws its button
 *  (see above). Market-wide sums under the market reader; only the verdict, the date and the
 *  public list rate leave. */
export async function buyLimitsFor(
  ctx: TenantContext,
  offer: { id: string; divisible: boolean; unitsAvailable: string; minLot: string | null },
  today: string,
): Promise<BuyLimits> {
  return asMarketReader(async (tx) => {
    const l = await one<{ rule_key: string; instrument: string; basis: string | null }>(
      tx,
      raw`select concat_ws(':', ir.provider::text, ir.instrument::text, ir.region, ir.data_class) as rule_key,
                 ir.instrument::text as instrument, l.corridor_reference_basis as basis
            from market.listing l
            join market.instrument_rule ir on ir.id = l.instrument_rule_id
           where l.id = ${offer.id}::uuid`,
    )
    const buyAgainOn = nextQuarterStart(today)
    if (!l) return { concentrated: false, buyAgainOn, listRate: null }
    const quarter = await buyerQuarterOf(tx, { ruleKey: l.rule_key, tenantId: ctx.tenantId, today })
    const { refuses } = buyerConcentration(l.instrument, quarter, smallestLift(offer))
    return { concentrated: refuses, buyAgainOn, listRate: corridorBasisOf(l.basis)?.facts?.listRate ?? null }
  })
}

export type PaymentMethodListRow = { id: string; brand: string | null; last4: string | null; verifiedAt: string | null; active: boolean; addedAt: string }

/** All the buyer's payment methods, newest first — the `/market/payment-method` list. */
export async function paymentMethodsFor(tx: Tx, tenantId: string): Promise<PaymentMethodListRow[]> {
  const found = await rows<{
    id: string
    brand: string | null
    last4: string | null
    verified_at: Date | string | null
    active: boolean
    added_at: Date | string
  }>(
    tx,
    raw`select id::text, brand, last4::text as last4, verified_at, active, added_at
          from market.buyer_payment_method
         where tenant_id = ${tenantId}::uuid
         order by added_at desc`,
  )
  return found.map((r) => ({ id: r.id, brand: r.brand, last4: r.last4, verifiedAt: toIso(r.verified_at), active: r.active, addedAt: toIso(r.added_at) ?? '' }))
}

/* What to DO about a missing step, and what the server calls it.

   `eligibilityFor` was called on exactly one of the eight buyer pages — /market/browse —
   so an ineligible buyer could open a request, have sellers invited, have sealed quotes
   submitted against it, wait out the window, and only then be refused at Accept, with every
   seller's work wasted. The fact is knowable before the first field is filled in. These two
   maps let any buyer page preflight it and say where to go, and let the actions refuse in
   the same vocabulary the page used. */

/** Where a reader goes to clear each step. Paths only — the caller routes them. Since W4 (A4
 *  H-6; B1-S N-6) every step is a sheet of the one Settings page, built by `settingsHref`. */
export const ELIGIBILITY_REMEDY: Record<EligibilityStep, string> = {
  kyb_tier: settingsHref('company', { sheet: 'verify' }),
  provider_account: settingsHref('connections', { sheet: 'provider-account' }),
  payment_method: settingsHref('payments', { sheet: 'payment-method' }),
  mirror_ack: settingsHref('agreements', { sheet: 'read', id: 'mirror_intermediation_ban' }),
}

/** The refusal code a Server Action raises for each step, so a typed URL that skips the
 *  page meets the same rule the page stated. Keys of `MARKET_BUYER_REFUSALS`. */
export const ELIGIBILITY_REFUSAL: Record<EligibilityStep, 'tier_required' | 'provider_account_unverified' | 'payment_method_missing' | 'mirror_acknowledgement_missing'> = {
  kyb_tier: 'tier_required',
  provider_account: 'provider_account_unverified',
  payment_method: 'payment_method_missing',
  mirror_ack: 'mirror_acknowledgement_missing',
}
