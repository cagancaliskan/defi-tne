import { describe, expect, it } from 'vitest'
import { dec, ZERO } from '@/domain/decimal'
import {
  DEFAULT_CAPS,
  assessPoint,
  attribution,
  comparatorFor,
  delistAfterSuspended,
  kAnon,
  outlierHold,
  pairKey,
  revisionAllowed,
  seriesCode,
  suspendAfterThreeFlagged,
  tenorBucket,
  type PrintInput,
} from '@/domain/index'

function print(over: Partial<PrintInput> & { sellerId: string; buyerId: string }): PrintInput {
  return {
    price: dec('3.00'),
    units: dec('1000'),
    basis: 'desk_brokered',
    isPrint: true,
    deskPrincipal: false,
    heldForReview: false,
    occurredAt: '2026-09-14T00:00:00.000Z',
    ...over,
  }
}

describe('domain/index — pairKey', () => {
  it('is order-independent and hashed (not the raw ids)', () => {
    expect(pairKey('a', 'b')).toBe(pairKey('b', 'a'))
    expect(pairKey('tenant-seller-1', 'tenant-buyer-1')).not.toContain('tenant-seller-1')
    expect(pairKey('a', 'b')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('domain/index — assessPoint thresholds (04 §8.2–8.5)', () => {
  it('5 tx from only 2 pairs is flagged (n_pairs < 3)', () => {
    const prints = [
      print({ sellerId: 's1', buyerId: 'b1' }),
      print({ sellerId: 's1', buyerId: 'b1' }),
      print({ sellerId: 's1', buyerId: 'b1' }),
      print({ sellerId: 's2', buyerId: 'b2' }),
      print({ sellerId: 's2', buyerId: 'b2' }),
    ]
    const r = assessPoint(prints)
    expect(r.nTx).toBe(5)
    expect(r.nPairs).toBe(2)
    expect(r.flagged).toBe(true)
    expect(r.flagReason).toContain('n_pairs_below_min')
  })

  it('5 tx from 5 unrelated pairs with no repeated counterparty passes clean', () => {
    const prints = [
      print({ sellerId: 's1', buyerId: 'b1' }),
      print({ sellerId: 's2', buyerId: 'b2' }),
      print({ sellerId: 's3', buyerId: 'b3' }),
      print({ sellerId: 's4', buyerId: 'b4' }),
      print({ sellerId: 's5', buyerId: 'b5' }),
    ]
    const r = assessPoint(prints)
    expect(r.nTx).toBe(5)
    expect(r.nPairs).toBe(5)
    expect(r.maxPairShare.toString()).toBe(dec('1').div(5).toString())
    expect(r.maxContributorShare.toString()).toBe(dec('1').div(5).toString())
    expect(r.flagged).toBe(false)
  })

  it('a pair at 41% of transactions is flagged; 40% exactly is not', () => {
    // 10 tx: same pair 4 times (40%) — passes
    const p40 = Array.from({ length: 10 }, (_, i) =>
      i < 4 ? print({ sellerId: 's1', buyerId: 'b1' }) : print({ sellerId: `s${i}`, buyerId: `b${i}` }),
    )
    const r40 = assessPoint(p40)
    expect(r40.maxPairShare.toString()).toBe('0.4')
    expect(r40.flagReason).not.toContain('pair_share_exceeded')

    // 100 tx: same pair 41 times (41%) — flagged
    const p41 = Array.from({ length: 100 }, (_, i) =>
      i < 41 ? print({ sellerId: 's1', buyerId: 'b1' }) : print({ sellerId: `s${i}`, buyerId: `b${i}` }),
    )
    const r41 = assessPoint(p41)
    expect(r41.maxPairShare.toString()).toBe('0.41')
    expect(r41.flagReason).toContain('pair_share_exceeded')
  })

  it('a contributor at 31% of transactions is flagged; the cap is exclusive at 30%', () => {
    // 100 tx, seller s1 appears on 31 of them via distinct pairs
    const prints = Array.from({ length: 100 }, (_, i) => (i < 31 ? print({ sellerId: 's1', buyerId: `b${i}` }) : print({ sellerId: `s${i}`, buyerId: `b${i}` })))
    const r = assessPoint(prints)
    expect(r.maxContributorShare.toString()).toBe('0.31')
    expect(r.flagged).toBe(true)
    expect(r.flagReason).toContain('contributor_share_exceeded')
  })

  it('related-party rows (desk_principal or !is_print) and held-for-review are excluded before counting', () => {
    const prints = [
      print({ sellerId: 's1', buyerId: 'b1' }),
      print({ sellerId: 's2', buyerId: 'b2' }),
      print({ sellerId: 's3', buyerId: 'b3' }),
      print({ sellerId: 's4', buyerId: 'b4' }),
      print({ sellerId: 's5', buyerId: 'b5' }),
      print({ sellerId: 's6', buyerId: 'b6', deskPrincipal: true }),
      print({ sellerId: 's7', buyerId: 'b7', isPrint: false }),
      print({ sellerId: 's8', buyerId: 'b8', heldForReview: true }),
    ]
    const r = assessPoint(prints)
    expect(r.nTx).toBe(5)
  })

  it('value is the volume-weighted average price of the eligible prints', () => {
    const prints = [
      print({ sellerId: 's1', buyerId: 'b1', price: dec('2.00'), units: dec('100') }),
      print({ sellerId: 's2', buyerId: 'b2', price: dec('4.00'), units: dec('300') }),
      print({ sellerId: 's3', buyerId: 'b3', price: dec('3.00'), units: dec('600') }),
    ]
    const r = assessPoint(prints, DEFAULT_CAPS)
    // (2*100 + 4*300 + 3*600) / 1000 = (200+1200+1800)/1000 = 3.2
    expect(r.value.toString()).toBe('3.2')
  })
})

describe('domain/index — attribution', () => {
  it('pricing + mix + composition sums exactly to the move, including entering/exiting segments', () => {
    const prev = [
      { segment: 'input', weight: dec('0.6'), price: dec('3.00') },
      { segment: 'output', weight: dec('0.4'), price: dec('15.00') },
    ]
    const curr = [
      { segment: 'input', weight: dec('0.5'), price: dec('3.20') },
      { segment: 'output', weight: dec('0.3'), price: dec('16.00') },
      { segment: 'cache_read', weight: dec('0.2'), price: dec('0.30') }, // new segment this period
    ]
    const prevValue = prev.reduce((s, l) => s.add(l.weight.mul(l.price)), ZERO)
    const currValue = curr.reduce((s, l) => s.add(l.weight.mul(l.price)), ZERO)
    const { pricing, mix, composition } = attribution(prev, curr)
    const total = pricing.add(mix).add(composition)
    expect(total.toDecimalPlaces(10).toString()).toBe(currValue.sub(prevValue).toDecimalPlaces(10).toString())
  })
})

describe('domain/index — revisionAllowed', () => {
  const point = { revisionNo: 0, publishedAt: '2026-09-14T00:00:00.000Z' }

  it('allows a revision at exactly 48h with no settlement and revision_no 0', () => {
    expect(revisionAllowed(point, '2026-09-16T00:00:00.000Z', false)).toBe(true)
  })

  it('refuses a revision at 49h', () => {
    expect(revisionAllowed(point, '2026-09-16T01:00:00.000Z', false)).toBe(false)
  })

  it('refuses a second revision (revision_no !== 0)', () => {
    expect(revisionAllowed({ revisionNo: 1, publishedAt: '2026-09-14T00:00:00.000Z' }, '2026-09-14T01:00:00.000Z', false)).toBe(false)
  })

  it('refuses once a settlement references the point, even within 48h', () => {
    expect(revisionAllowed(point, '2026-09-14T01:00:00.000Z', true)).toBe(false)
  })
})

describe('domain/index — suspend / delist', () => {
  it('suspends only once the last three points are all flagged', () => {
    expect(suspendAfterThreeFlagged([{ flagged: true }, { flagged: true }])).toBe(false) // only 2
    expect(suspendAfterThreeFlagged([{ flagged: false }, { flagged: true }, { flagged: true }])).toBe(false)
    expect(suspendAfterThreeFlagged([{ flagged: true }, { flagged: true }, { flagged: true }])).toBe(true)
    expect(suspendAfterThreeFlagged([{ flagged: false }, { flagged: true }, { flagged: true }, { flagged: true }])).toBe(true)
  })

  it('delists at 20 business days suspended, not 19', () => {
    expect(delistAfterSuspended(19)).toBe(false)
    expect(delistAfterSuspended(20)).toBe(true)
  })
})

describe('domain/index — outlierHold', () => {
  it('holds a print more than 30% away from the last unflagged point; exactly 30% does not hold', () => {
    expect(outlierHold(dec('3.90'), dec('3.00'))).toBe(false) // +30% exactly — band is strict (>), not ≥
    expect(outlierHold(dec('4.00'), dec('3.00'))).toBe(true) // +33%
    expect(outlierHold(dec('2.20'), dec('3.00'))).toBe(false) // within band
  })
})

describe('domain/index — comparatorFor', () => {
  const listEquivalent = { value: dec('4.50'), ref: 'list:azure_ptu', observedAt: '2026-09-01T00:00:00.000Z' }

  it('falls back to list_rate_equivalent when no unflagged point exists', () => {
    const c = comparatorFor('TE.azure_ptu.eu-west.D2.6-12', null, listEquivalent)
    expect(c.kind).toBe('list_rate_equivalent')
  })

  it('switches to index once an unflagged point exists', () => {
    const c = comparatorFor('TE.azure_ptu.eu-west.D2.6-12', { value: dec('3.85'), observedAt: '2026-09-10T00:00:00.000Z' }, listEquivalent)
    expect(c.kind).toBe('index')
    expect(c.value.toString()).toBe('3.85')
  })
})

describe('domain/index — kAnon', () => {
  it('requires ≥5 contributors and no single contributor above 30%', () => {
    const enough = Array.from({ length: 5 }, (_, i) => ({ contributorId: `c${i}`, share: dec('0.20') }))
    expect(kAnon(enough).ok).toBe(true)

    const tooFew = Array.from({ length: 4 }, (_, i) => ({ contributorId: `c${i}`, share: dec('0.25') }))
    expect(kAnon(tooFew).ok).toBe(false)
    expect(kAnon(tooFew).reasons).toContain('fewer_than_min_contributors')

    const concentrated = [
      { contributorId: 'c0', share: dec('0.31') },
      { contributorId: 'c1', share: dec('0.20') },
      { contributorId: 'c2', share: dec('0.20') },
      { contributorId: 'c3', share: dec('0.15') },
      { contributorId: 'c4', share: dec('0.14') },
    ]
    expect(kAnon(concentrated).ok).toBe(false)
    expect(kAnon(concentrated).reasons).toContain('contributor_share_exceeded')
  })
})

describe('domain/index — seriesCode / tenorBucket', () => {
  it('formats TE.<instrument>.<region>.<data_class>.<tenor>', () => {
    expect(seriesCode('azure_ptu', 'west_europe', 'D2', '6-12')).toBe('TE.azure_ptu.west_europe.D2.6-12')
  })

  it('buckets remaining days into the four tenor buckets', () => {
    expect(tenorBucket(30)).toBe('0-3')
    expect(tenorBucket(150)).toBe('3-6')
    expect(tenorBucket(300)).toBe('6-12')
    expect(tenorBucket(400)).toBe('12+')
  })
})
