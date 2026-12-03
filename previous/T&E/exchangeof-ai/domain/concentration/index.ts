/* concentration — the anti-wash / anti-relay share caps (08 §2.1, threats A4–A5; 04 §8.3;
   `docs/design/panel/integrity.md` §3.16).

   Every function here answers the same shape of question — "is this share of a pool too
   large" — so they share one `share()` helper and one `ShareResult`. Caps marked [EST]
   are the founder's seed figures per 08 §2.1/threats A4–A5; the index caps (pair 0.40,
   contributor 0.30) are 04 §8.3's IOSCO-P7 population rules and are not estimates. */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'

export interface ShareResult {
  ratio: Decimal
  cap: Decimal
  /** Strictly greater than the cap — the corpus's own thresholds are stated as
   *  "no single X >N%", so exactly at the cap does not exceed it. */
  exceeds: boolean
}

const BUYER_SHARE_CAP = new Decimal('0.20') // 08 threat A4 [EST]: 20% of quarterly transferred units per instrument
const AMBER_SELLER_SHARE_CAP = new Decimal('0.20') // 08 §2.4: seller capped at 20% of trailing-90d attested notional in the amber band
const CONTRIBUTOR_SHARE_CAP = new Decimal('0.30') // 04 §8.3
const PAIR_SHARE_CAP = new Decimal('0.40') // 04 §8.3
const NEW_SELLER_WINDOW_DAYS = 90 // 08 §2.1: lower listing cap + 25% collateral until 90 clean days
const NEW_SELLER_COLLATERAL_RATE = new Decimal('0.25') // 08 §2.1
const CARD_CAP_USD = new Decimal('25000') // 08 threat A5 [EST]: card buyers capped $25k/month until 90 clean days
const CARD_CAP_CLEAN_DAYS = 90 // 08 threat A5 [EST]
const MS_PER_DAY = 24 * 60 * 60 * 1000

function share(part: DecimalLike, whole: DecimalLike, cap: Decimal): ShareResult {
  const w = dec(whole)
  const ratio = w.isZero() ? ZERO : dec(part).div(w)
  return { ratio, cap, exceeds: ratio.gt(cap) }
}

/** 08 threat A4: buyer concentration cap per instrument — a relay acquiring below-list
 *  capacity to resell shows up as one buyer taking too much of one instrument's
 *  quarterly transferred volume. `_instrument` identifies which pool `quarterUnits` and
 *  `buyerUnits` were already aggregated over by the caller; the ratio math does not need
 *  it, so it is kept only for the call-site to be self-documenting. */
export function buyerShare(_instrument: string, quarterUnits: DecimalLike, buyerUnits: DecimalLike): ShareResult {
  return share(buyerUnits, quarterUnits, BUYER_SHARE_CAP)
}

/** Minimum quarterly volume, in slices, before the 20% buyer cap is applied. Below it the
 *  first trades of a quarter would all be 100% "concentrated" and nothing could ever
 *  match. The corpus states the cap and not the base; this is the choice, reported. */
export const BUYER_CAP_MIN_SLICES = 5

/** What one instrument's calendar quarter already holds, as `market.slice` sums it (matched
 *  and not released): every buyer's units, this buyer's units, and the number of slices. */
export interface BuyerQuarter {
  quarterUnits: DecimalLike
  buyerUnits: DecimalLike
  slices: number
}

export interface BuyerConcentration {
  share: ShareResult
  /** The buy is refused `buyer_concentration`: the quarter has reached its minimum volume and
   *  the buyer's share with this slice would be above the cap. */
  refuses: boolean
}

/** 08 §2.1 / threat A4, the ONE copy of the rule's arithmetic: would a slice of `units` take this
 *  buyer's share of the instrument's quarter over the cap? The match refuses on it under its lock
 *  (lib/actions/transfers/core/match.ts); the Buy sheet asks it before the press
 *  (lib/queries/market-buyer/eligibility.ts `buyLimitsFor`), so a buyer is never shown a button
 *  that can only refuse. Exactly at the cap is not above it. */
export function buyerConcentration(instrument: string, q: BuyerQuarter, units: DecimalLike): BuyerConcentration {
  const share = buyerShare(instrument, dec(q.quarterUnits).plus(dec(units)), dec(q.buyerUnits).plus(dec(units)))
  return { share, refuses: q.slices + 1 >= BUYER_CAP_MIN_SLICES && share.exceeds }
}

/** The first day of the calendar quarter after `isoDate` (`YYYY-MM-DD`): when the buyer's share
 *  is counted afresh. `2026-10-10` → `2027-01-01`. */
export function nextQuarterStart(isoDate: string): string {
  const y = Number.parseInt(isoDate.slice(0, 4), 10)
  const m = Number.parseInt(isoDate.slice(5, 7), 10)
  const start = Math.floor((m - 1) / 3) * 3 + 4
  return start > 12 ? `${y + 1}-01-01` : `${y}-${String(start).padStart(2, '0')}-01`
}

/** 08 §2.4: the amber (held/distressed) band's own concentration cap — a seller cannot
 *  run more than 20% of its trailing-90-day attested notional through the distressed
 *  band, on top of the 10%→25% collateral step-up. */
export function amberSellerShare(sellerAmberNotional90d: DecimalLike, sellerAttestedNotional90d: DecimalLike): ShareResult {
  return share(sellerAmberNotional90d, sellerAttestedNotional90d, AMBER_SELLER_SHARE_CAP)
}

/** 04 §8.3 (IOSCO P7): no single contributor may exceed 30% of assessed volume in an
 *  index window, or the point is flagged. */
export function contributorShare(contributorVolume: DecimalLike, totalVolume: DecimalLike): ShareResult {
  return share(contributorVolume, totalVolume, CONTRIBUTOR_SHARE_CAP)
}

/** 04 §8.3 (IOSCO P7): no single counterparty pair may exceed 40% of assessed volume. */
export function pairShare(pairVolume: DecimalLike, totalVolume: DecimalLike): ShareResult {
  return share(pairVolume, totalVolume, PAIR_SHARE_CAP)
}

export interface NewSellerCapResult {
  daysSinceOnboarding: number
  /** Still inside the new-seller window — the lower listing cap and 25% collateral apply. */
  withinWindow: boolean
  collateralRate: Decimal
}

/** 08 §2.1: "a 30-day-old company can be legitimate, but enters with a lower listing cap
 *  and 25% collateral until 90 clean days." At exactly 90 days the window has closed. */
export function newSellerCap(sellerSince: Date, now: Date): NewSellerCapResult {
  const daysSinceOnboarding = Math.floor((now.getTime() - sellerSince.getTime()) / MS_PER_DAY)
  const withinWindow = daysSinceOnboarding < NEW_SELLER_WINDOW_DAYS
  return { daysSinceOnboarding, withinWindow, collateralRate: withinWindow ? NEW_SELLER_COLLATERAL_RATE : ZERO }
}

export interface CardCapResult {
  /** The active cap, or `null` once the buyer has cleared the 90-day window (uncapped). */
  capUsd: Decimal | null
  monthSpend: Decimal
  exceeds: boolean
}

/** 08 threat A5 [EST]: card buyers capped at $25k/month until 90 clean days. */
export function cardCap(monthSpend: DecimalLike, cleanDays: number): CardCapResult {
  const spend = dec(monthSpend)
  const capped = cleanDays < CARD_CAP_CLEAN_DAYS
  return { capUsd: capped ? CARD_CAP_USD : null, monthSpend: spend, exceeds: capped && spend.gt(CARD_CAP_USD) }
}
