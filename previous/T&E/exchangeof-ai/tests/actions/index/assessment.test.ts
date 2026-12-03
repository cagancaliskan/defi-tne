/* The arithmetic every index action and job shares (lib/index/assessment.ts) — the layer
   between the stored reference rows and `domain/index.assessPoint`, tested without a
   database. What it pins:

     · Series A as seeded is one print short (4 tx / 4 pairs ⇒ flagged, an assessment) and the
       walkthrough's print makes it publishable (5 / 5 ⇒ unflagged) — ADR-20.
     · every exclusion is decided, carries its reason and never counts (Invariant 10; P18);
     · the four thresholds at their boundaries (04 §8.3; Invariant 20);
     · the published value is computed from the STORED shares, so a recompute from the trail
       reproduces it to the last digit (05 §5);
     · attribution sums exactly to the move (04 §8.5). */
import { describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { DEFAULT_CAPS } from '@/domain/index'
import {
  assessWindow,
  attributionJson,
  basketOf,
  exclusionOf,
  fromStoredInputs,
  inTenorBucket,
  methodologyParams,
  shares,
  type ReferenceRow,
} from '@/lib/index/assessment'

let n = 0
function print(seller: string, buyer: string, rate: string, over: Partial<ReferenceRow> = {}): ReferenceRow {
  n += 1
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    basis: 'desk_brokered',
    rate,
    observedAt: '2026-09-10T09:00:00.000Z',
    tenorEnd: '2027-05-10T09:00:00.000Z',
    sellerTenantId: seller,
    buyerTenantId: buyer,
    isPrint: true,
    deskPrincipal: false,
    heldForReview: false,
    units: null,
    ...over,
  }
}

const seriesA = () => [
  print('seller-01', 'buyer-01', '96.4000000000'),
  print('seller-02', 'buyer-02', '98.1000000000'),
  print('seller-03', 'buyer-03', '95.7500000000'),
  print('seller-04', 'buyer-04', '97.2000000000'),
]

describe('Series A — one print short, then publishable (ADR-20)', () => {
  it('four prints from four pairs is flagged: an assessment, not an index', () => {
    const a = assessWindow(seriesA(), DEFAULT_CAPS)
    expect(a.draft.nTx).toBe(4)
    expect(a.draft.nPairs).toBe(4)
    expect(a.draft.flagged).toBe(true)
    expect(a.draft.flagReason).toContain('n_tx_below_min')
    expect(a.counterparties).toBe(8)
  })

  it('the walkthrough print makes it 5 / 5 and unflagged, from ten counterparties', () => {
    const a = assessWindow([...seriesA(), print('northwind', 'lakeshore', '99.0000000000', { units: '12' })], DEFAULT_CAPS)
    expect(a.draft.nTx).toBe(5)
    expect(a.draft.nPairs).toBe(5)
    expect(a.draft.flagged).toBe(false)
    expect(a.draft.maxPairShare.toString()).toBe('0.2')
    expect(a.draft.maxContributorShare.toString()).toBe('0.2')
    expect(a.counterparties).toBe(10)
  })
})

describe('exclusions are decided, reasoned and never counted (Invariant 10; 04 §8.4 P18)', () => {
  it('names the reason for each excluded row', () => {
    expect(exclusionOf(print('s', 'b', '1', { heldForReview: true }))).toBe('held_for_review')
    expect(exclusionOf(print('s', 'b', '1', { deskPrincipal: true }))).toBe('desk_principal')
    expect(exclusionOf(print('s', 'b', '1', { isPrint: false }))).toBe('not_a_print')
    expect(exclusionOf(print('s', null as unknown as string, '1'))).toBe('parties_unknown')
    expect(exclusionOf(print('s', 'b', '1'))).toBeNull()
  })

  it('a related-party (UBO overlap) trade and an outlier hold do not reach the thresholds', () => {
    const rows = [
      ...seriesA(),
      print('anadolu-enerji', 'anadolu-perakende', '10.0000000000', { isPrint: false }),
      print('harbourline', 'lakeshore', '150.0000000000', { heldForReview: true }),
    ]
    const a = assessWindow(rows, DEFAULT_CAPS)
    expect(a.draft.nTx).toBe(4)
    expect(a.draft.flagged).toBe(true)
    const excluded = a.decisions.filter((d) => !d.included)
    expect(excluded.map((d) => d.exclusionReason).sort()).toEqual(['held_for_review', 'not_a_print'])
    expect(excluded.every((d) => d.weight === null)).toBe(true)
    // the value is the mean of the four included prints only
    expect(a.draft.value.toDecimalPlaces(4).toString()).toBe('96.8625')
  })
})

describe('the four thresholds at their boundaries (04 §8.3)', () => {
  it('a pair at 0.40 passes; a pair at 3/7 ≈ 0.43 is flagged', () => {
    const atCap = assessWindow([print('a', 'b', '1'), print('a', 'b', '1'), print('c', 'd', '1'), print('e', 'f', '1'), print('g', 'h', '1')], DEFAULT_CAPS)
    expect(atCap.draft.maxPairShare.toString()).toBe('0.4')
    // contributor a appears in 2/5 = 0.40 > 0.30 — that cap, not the pair cap, flags it
    expect(atCap.draft.flagReason).not.toContain('pair_share_exceeded')
    const over = assessWindow(
      [print('a', 'b', '1'), print('a', 'b', '1'), print('a', 'b', '1'), print('c', 'd', '1'), print('e', 'f', '1'), print('g', 'h', '1'), print('i', 'j', '1')],
      DEFAULT_CAPS,
    )
    expect(over.draft.flagReason).toContain('pair_share_exceeded')
  })

  it('a contributor above 0.30 flags an otherwise complete window', () => {
    const rows = [print('x', 'b1', '1'), print('x', 'b2', '1'), print('s3', 'b3', '1'), print('s4', 'b4', '1'), print('s5', 'b5', '1')]
    const a = assessWindow(rows, DEFAULT_CAPS)
    expect(a.draft.nTx).toBe(5)
    expect(a.draft.nPairs).toBe(5)
    expect(a.draft.maxContributorShare.toString()).toBe('0.4')
    expect(a.draft.flagged).toBe(true)
    expect(a.draft.flagReason).toEqual(['contributor_share_exceeded'])
  })

  it('five transactions but only two unrelated pairs is flagged', () => {
    const rows = [print('a', 'b', '1'), print('a', 'b', '1'), print('a', 'b', '1'), print('c', 'd', '1'), print('c', 'd', '1')]
    expect(assessWindow(rows, DEFAULT_CAPS).draft.flagReason).toContain('n_pairs_below_min')
  })
})

describe('reproducibility (05 §5)', () => {
  it('volume shares are rounded by largest remainder and sum to exactly 1', () => {
    const s = shares([dec(1), dec(1), dec(1)])
    expect(s.map((x) => x.toString())).toEqual(['0.3334', '0.3333', '0.3333'])
    expect(s.reduce((t, x) => t.add(x), dec(0)).toString()).toBe('1')
  })

  it('a recompute from the stored decisions reproduces the published value to the last digit', () => {
    const rows = [...seriesA(), print('s5', 'b5', '101.3333333333', { units: '7' })]
    const live = assessWindow(rows, DEFAULT_CAPS)
    const stored = fromStoredInputs(rows, live.decisions, DEFAULT_CAPS)
    expect(stored.draft.value.eq(live.draft.value)).toBe(true)
    expect(stored.draft.nTx).toBe(live.draft.nTx)
    expect(stored.draft.flagged).toBe(live.draft.flagged)
  })

  it('reads the signed params and falls back to the corpus caps', () => {
    const d = methodologyParams('ref-v0', null)
    expect([d.caps.nTx, d.caps.nPairs, d.caps.pair.toString(), d.caps.contributor.toString()]).toEqual([5, 3, '0.4', '0.3'])
    expect([d.revisionHours, d.consultationDays, d.windowDays, d.outlierBand.toString()]).toEqual([48, 60, 30, '0.3'])
    const custom = methodologyParams('ref-v1', { thresholds: { n_tx: 7 }, outlier_band: 0.25, assessment_window_days: 14 })
    expect(custom.caps.nTx).toBe(7)
    expect(custom.outlierBand.toString()).toBe('0.25')
    expect(custom.windowDays).toBe(14)
  })

  it('places a print in its tenor bucket from observation to tenor end, and refuses one with no tenor', () => {
    expect(inTenorBucket({ observedAt: '2026-09-14T09:00:00.000Z', tenorEnd: '2027-04-02T00:00:00.000Z' }, '6-12')).toBe(true)
    expect(inTenorBucket({ observedAt: '2026-09-14T09:00:00.000Z', tenorEnd: '2026-10-20T00:00:00.000Z' }, '6-12')).toBe(false)
    expect(inTenorBucket({ observedAt: '2026-09-14T09:00:00.000Z', tenorEnd: null }, '6-12')).toBe(false)
  })
})

describe('Pricing / Mix / Composition (04 §8.5)', () => {
  it('sums exactly to the move between two published baskets', () => {
    const day1 = [print('a', 'b', '10'), print('c', 'd', '12')]
    const a1 = assessWindow(day1, DEFAULT_CAPS)
    const day2 = [...day1, print('e', 'f', '20', { basis: 'venue_print' })]
    const a2 = assessWindow(day2, DEFAULT_CAPS)
    const attr = attributionJson(basketOf(day1, a1.decisions), basketOf(day2, a2.decisions), '2026-09-10')
    const move = a2.draft.value.sub(a1.draft.value)
    // exact to the stored precision (numeric(20,10)); a segment price is a division, so the
    // identity holds to the 40-digit context, not to the last digit of it
    expect(dec(attr.pricing).add(attr.mix).add(attr.composition).toDecimalPlaces(10).eq(move.toDecimalPlaces(10))).toBe(true)
    expect(attr.previous_as_of).toBe('2026-09-10')
  })

  it('the first published point carries a zero attribution and no previous day', () => {
    const a = assessWindow(seriesA(), DEFAULT_CAPS)
    expect(attributionJson(null, a.basket, null)).toEqual({ pricing: '0', mix: '0', composition: '0', previous_as_of: null })
  })
})
