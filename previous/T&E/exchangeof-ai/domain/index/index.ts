/* domain/index — 2·1 reference index assessment. Pure TS, deterministic, no I/O
   (RFC 8785-style hashing via node:crypto is a pure function, not I/O). */
import { createHash } from 'node:crypto'
import { dec, type Decimal, ZERO } from '@/domain/decimal'
import type { ReferenceBasis } from '@/domain/enums'
import { diffHours, type IsoZ } from '@/domain/lifecycle/time'
import type {
  AssessCaps,
  Attribution,
  Basket,
  Comparator,
  ContributorShare,
  FlaggedPoint,
  KAnonResult,
  ListEquivalentComparatorInput,
  PrintInput,
  RevisionCheckInput,
  SeriesPointDraft,
  TenorBucket,
} from './types'

export * from './types'

export const DEFAULT_CAPS: AssessCaps = { nTx: 5, nPairs: 3, pair: dec('0.40'), contributor: dec('0.30') }

/** Sorted, hashed pair identity — order-independent (`pairKey(a,b) === pairKey(b,a)`) so
 *  concentration counting does not double an unordered relationship. Hashed, not the raw
 *  ids, because pair identities cross the index barrier into `assessPoint`'s counts —
 *  never the party names themselves (GOV3). */
export function pairKey(sellerId: string, buyerId: string): string {
  const [a, b] = [sellerId, buyerId].sort()
  return createHash('sha256').update(`${a}|${b}`).digest('hex')
}

function excludeRelatedParty(prints: readonly PrintInput[]): PrintInput[] {
  // related-party (desk_principal or !is_print) and held_for_review excluded BEFORE
  // counting — 04 §8.2 / Invariant 10.
  return prints.filter((p) => !p.deskPrincipal && p.isPrint && !p.heldForReview)
}

/** Nearest-rank percentile over an ascending array. [EST]: the corpus specifies the caps
 *  (5 tx / 3 pairs / 40% / 30%) but not a percentile method; nearest-rank is the simplest
 *  method that needs no interpolation assumption, chosen and documented here. */
function percentile(sortedAsc: readonly Decimal[], p: number): Decimal {
  if (sortedAsc.length === 0) return ZERO
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1))
  return sortedAsc[idx]!
}

/** One series-point draft from a window of candidate prints (04 §8.2–8.5; 20 §9).
 *  Concentration shares are counted by transaction, matching the corpus's own worked
 *  examples ("5 tx from 2 pairs", "pair 0.41") rather than volume-weighted — [EST]. */
export function assessPoint(prints: readonly PrintInput[], caps: AssessCaps = DEFAULT_CAPS): SeriesPointDraft {
  const eligible = excludeRelatedParty(prints)
  const nTx = eligible.length

  const pairCounts = new Map<string, number>()
  const contributorCounts = new Map<string, number>()
  const basisCounts = new Map<ReferenceBasis, number>()
  for (const p of eligible) {
    const key = pairKey(p.sellerId, p.buyerId)
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
    contributorCounts.set(p.sellerId, (contributorCounts.get(p.sellerId) ?? 0) + 1)
    contributorCounts.set(p.buyerId, (contributorCounts.get(p.buyerId) ?? 0) + 1)
    basisCounts.set(p.basis, (basisCounts.get(p.basis) ?? 0) + 1)
  }
  const nPairs = pairCounts.size
  const maxPairCount = pairCounts.size ? Math.max(...pairCounts.values()) : 0
  const maxContributorCount = contributorCounts.size ? Math.max(...contributorCounts.values()) : 0
  const maxPairShare = nTx === 0 ? ZERO : dec(maxPairCount).div(nTx)
  const maxContributorShare = nTx === 0 ? ZERO : dec(maxContributorCount).div(nTx)

  const reasons: string[] = []
  if (nTx < caps.nTx) reasons.push('n_tx_below_min')
  if (nPairs < caps.nPairs) reasons.push('n_pairs_below_min')
  if (maxPairShare.gt(caps.pair)) reasons.push('pair_share_exceeded')
  if (maxContributorShare.gt(caps.contributor)) reasons.push('contributor_share_exceeded')
  const flagged = reasons.length > 0

  const totalUnits = eligible.reduce((s, p) => s.add(p.units), ZERO)
  const value = totalUnits.isZero() ? ZERO : eligible.reduce((s, p) => s.add(p.price.mul(p.units)), ZERO).div(totalUnits)
  const pricesAsc = [...eligible].sort((a, b) => a.price.cmp(b.price)).map((p) => p.price)
  const p10 = percentile(pricesAsc, 10)
  const p90 = percentile(pricesAsc, 90)

  const basisComposition: Partial<Record<ReferenceBasis, Decimal>> = {}
  for (const [basis, count] of basisCounts) basisComposition[basis] = dec(count).div(nTx || 1)

  return { value, p10, p90, nTx, nPairs, maxPairShare, maxContributorShare, basisComposition, flagged, flagReason: reasons }
}

/** Three-way move decomposition: `pricing + mix + composition === curr.value − prev.value`
 *  exactly (identity: Σw1p1 − Σw0p0 = Σw0·Δp + Σp0·Δw + ΣΔw·Δp), including segments that
 *  only exist on one side (entries/exits fall out of the cross term, `composition`). */
export function attribution(prev: Basket, curr: Basket): Attribution {
  const segments = new Set<string>([...prev.map((l) => l.segment), ...curr.map((l) => l.segment)])
  const prevMap = new Map(prev.map((l) => [l.segment, l]))
  const currMap = new Map(curr.map((l) => [l.segment, l]))

  let pricing = ZERO
  let mix = ZERO
  let composition = ZERO
  for (const seg of segments) {
    const p0 = prevMap.get(seg)
    const p1 = currMap.get(seg)
    const w0 = p0?.weight ?? ZERO
    const pr0 = p0?.price ?? ZERO
    const w1 = p1?.weight ?? ZERO
    const pr1 = p1?.price ?? ZERO
    const dw = w1.sub(w0)
    const dp = pr1.sub(pr0)
    pricing = pricing.add(w0.mul(dp))
    mix = mix.add(pr0.mul(dw))
    composition = composition.add(dw.mul(dp))
  }
  return { pricing, mix, composition }
}

/** `revision_no` must be 0, the edit must land within 48h of publication, and there must
 *  be no settlement referencing the point yet (index §12 / brief: "one revision within
 *  48h"). */
export function revisionAllowed(point: RevisionCheckInput, now: IsoZ, hasSettlement: boolean): boolean {
  if (hasSettlement) return false
  if (point.revisionNo !== 0) return false
  return diffHours(point.publishedAt, now) <= 48
}

/** True once the most recent 3 points in the series (assumed caller-ordered, oldest
 *  first) are all flagged — "three consecutive flagged days suspend" (04 §8.2–8.5). */
export function suspendAfterThreeFlagged(points: readonly FlaggedPoint[]): boolean {
  if (points.length < 3) return false
  return points.slice(-3).every((p) => p.flagged)
}

/** 20 business days suspended ⇒ de-list (a job-computed business-day count is the input;
 *  business-day arithmetic itself is P3e's `domain/clock`). */
export function delistAfterSuspended(businessDaysSuspended: number): boolean {
  return businessDaysSuspended >= 20
}

/** A candidate print more than `band` away from the last unflagged point is held for
 *  review rather than folded straight in. `lastUnflagged` of 0 never triggers a hold
 *  (nothing to compare a ratio against) — [EST], documented rather than throwing. */
export function outlierHold(price: Decimal, lastUnflagged: Decimal, band: Decimal = dec('0.30')): boolean {
  if (lastUnflagged.isZero()) return false
  const deviation = price.sub(lastUnflagged).abs().div(lastUnflagged.abs())
  return deviation.gt(band)
}

/** `index` comparator only once an unflagged point exists for the series; otherwise the
 *  UI falls back to `list_rate_equivalent` (ADR-02). */
export function comparatorFor(
  seriesKey: string,
  latestUnflaggedPoint: { value: Decimal; observedAt: IsoZ } | null,
  listEquivalent: ListEquivalentComparatorInput,
): Comparator {
  if (latestUnflaggedPoint) {
    return { kind: 'index', value: latestUnflaggedPoint.value, ref: seriesKey, observedAt: latestUnflaggedPoint.observedAt }
  }
  return { kind: 'list_rate_equivalent', value: listEquivalent.value, ref: listEquivalent.ref, observedAt: listEquivalent.observedAt }
}

/** k-anonymity: ≥`min` distinct contributors and no single contributor above `maxShare`
 *  (05 §5 / 20 §12 provider briefing rung). */
export function kAnon(contributors: readonly ContributorShare[], min = 5, maxShare: Decimal = dec('0.30')): KAnonResult {
  const reasons: string[] = []
  if (contributors.length < min) reasons.push('fewer_than_min_contributors')
  const maxObserved = contributors.reduce((m, c) => (c.share.gt(m) ? c.share : m), ZERO)
  if (maxObserved.gt(maxShare)) reasons.push('contributor_share_exceeded')
  return { ok: reasons.length === 0, reasons }
}

/** `TE.<instrument>.<region>.<data_class>.<tenor>` (20 §9). */
export function seriesCode(instrument: string, region: string, dataClass: string, tenor: TenorBucket): string {
  return `TE.${instrument}.${region}.${dataClass}.${tenor}`
}

/** [EST]: bucket edges in months, approximated as 30-day months (the corpus names the
 *  four buckets — 0-3, 3-6, 6-12, 12+ months — without giving exact day thresholds). */
export function tenorBucket(remainingDays: number): TenorBucket {
  const months = remainingDays / 30
  if (months <= 3) return '0-3'
  if (months <= 6) return '3-6'
  if (months <= 12) return '6-12'
  return '12+'
}
