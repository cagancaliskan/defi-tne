import { describe, expect, it } from 'vitest'
import { dec } from '@/domain/decimal'
import { FixedClock } from '@/lib/clock'
import {
  acceptQuote,
  expireQuotes,
  modeTrigger,
  openRfq,
  quoteValidUntil,
  revealQuotes,
  reversalDue,
  submitQuote,
  twoSidedCoverage,
  type QuoteRecord,
  type RfqRecord,
} from '@/domain/rfq'

const DEADLINE = '2026-09-14T12:00:00.000Z'
const rfq: RfqRecord = { id: 'rfq-1', instrumentKind: 'openai_gc', deadlineAt: DEADLINE, state: 'open' }

function quote(id: string, sellerId: string, price: string): QuoteRecord {
  return { id, rfqId: rfq.id, listingId: `listing-${id}`, sellerId, price: dec(price), submittedAt: '2026-09-13T00:00:00.000Z', state: 'sealed' }
}

describe('domain/rfq — openRfq', () => {
  it('refuses a request that carries any delivery-date field, before checking anything else', () => {
    const clock = new FixedClock('2026-09-01T00:00:00.000Z')
    const result = openRfq(
      { instrumentKind: 'openai_gc', units: dec('100'), deadlineAt: '2026-09-20T00:00:00.000Z', deliveryDate: '2026-10-01' },
      { priceMode: 'rfq' },
      clock,
    )
    expect(result).toEqual({ refused: 'future_delivery', logTripwire: true })
  })

  it('opens on a valid request against an rfq-priced instrument', () => {
    const clock = new FixedClock('2026-09-01T00:00:00.000Z')
    const result = openRfq({ instrumentKind: 'openai_gc', units: dec('100'), deadlineAt: '2026-09-20T00:00:00.000Z' }, { priceMode: 'rfq' }, clock)
    expect('refused' in result).toBe(false)
  })

  it('refuses on a non-rfq instrument and on a deadline that is not in the future', () => {
    const clock = new FixedClock('2026-09-01T00:00:00.000Z')
    expect(openRfq({ instrumentKind: 'azure_ptu', units: dec('1'), deadlineAt: '2026-09-20T00:00:00.000Z' }, { priceMode: 'desk' }, clock)).toEqual({
      refused: 'instrument_not_rfq',
    })
    expect(openRfq({ instrumentKind: 'openai_gc', units: dec('1'), deadlineAt: '2026-08-01T00:00:00.000Z' }, { priceMode: 'rfq' }, clock)).toEqual({
      refused: 'deadline_not_in_future',
    })
  })
})

describe('domain/rfq — sealed until deadline (the core invariant)', () => {
  it('submitQuote refuses at/after the deadline', () => {
    const before = submitQuote(rfq, { id: 'l1', sellerId: 's1' }, dec('3.10'), new FixedClock('2026-09-14T11:59:59.999Z'))
    expect('refused' in before).toBe(false)
    const atDeadline = submitQuote(rfq, { id: 'l1', sellerId: 's1' }, dec('3.10'), new FixedClock(DEADLINE))
    expect(atDeadline).toEqual({ refused: 'deadline_passed' })
    const after = submitQuote(rfq, { id: 'l1', sellerId: 's1' }, dec('3.10'), new FixedClock('2026-09-15T00:00:00.000Z'))
    expect(after).toEqual({ refused: 'deadline_passed' })
  })

  it('quotes are opaque — only a count — before the deadline; fully revealed at/after it', () => {
    const quotes = [quote('q1', 's1', '3.10'), quote('q2', 's2', '2.95')]
    const beforeReveal = revealQuotes(rfq, quotes, new FixedClock('2026-09-14T11:00:00.000Z'))
    expect(beforeReveal).toEqual({ sealed: true, n: 2 })
    expect((beforeReveal as { quotes?: unknown }).quotes).toBeUndefined()

    const revealed = revealQuotes(rfq, quotes, new FixedClock(DEADLINE))
    expect(revealed.sealed).toBe(false)
    if (!revealed.sealed) {
      expect(revealed.quotes).toHaveLength(2)
      expect(revealed.quotes[0]!.price.toString()).toBe('3.1')
      expect(revealed.quotes[0]!.validUntil).toBe(quoteValidUntil(rfq))
    }
  })

  it('quoteValidUntil is exactly deadline_at + 48h (ADR-12)', () => {
    expect(quoteValidUntil(rfq)).toBe('2026-09-16T12:00:00.000Z')
  })
})

describe('domain/rfq — acceptQuote', () => {
  const q = quote('q1', 's1', '3.10')

  it('refuses before reveal and after the 48h validity window; accepts in between', () => {
    expect(acceptQuote(rfq, q, dec('10'), new FixedClock('2026-09-14T11:00:00.000Z'))).toEqual({ refused: 'not_revealed' })
    const ok = acceptQuote(rfq, q, dec('10'), new FixedClock('2026-09-15T00:00:00.000Z'))
    expect('refused' in ok).toBe(false)
    expect(acceptQuote(rfq, q, dec('10'), new FixedClock('2026-09-16T12:00:00.001Z'))).toEqual({ refused: 'expired' })
    // exactly at validUntil is still valid (inclusive boundary)
    expect('refused' in acceptQuote(rfq, q, dec('10'), new FixedClock('2026-09-16T12:00:00.000Z'))).toBe(false)
  })

  it('refuses on a cancelled rfq', () => {
    const cancelled: RfqRecord = { ...rfq, state: 'cancelled' }
    expect(acceptQuote(cancelled, q, dec('10'), new FixedClock('2026-09-15T00:00:00.000Z'))).toEqual({ refused: 'not_open' })
  })
})

describe('domain/rfq — expireQuotes', () => {
  it('produces a venue_quote reference for every unaccepted quote once validity has passed, and none before', () => {
    const quotes = [quote('q1', 's1', '3.10'), quote('q2', 's2', '2.95')]
    expect(expireQuotes(rfq, quotes, new FixedClock('2026-09-15T00:00:00.000Z'), null)).toEqual([])
    const refs = expireQuotes(rfq, quotes, new FixedClock('2026-09-16T12:00:00.000Z'), 'q1')
    expect(refs).toHaveLength(1)
    expect(refs[0]!.basis).toBe('venue_quote')
    expect(refs[0]!.quoteId).toBe('q2')
  })
})

describe('domain/rfq — modeTrigger', () => {
  it('recommends rfq once ≥10 attested listings and ≥5 active buyers, below posted thresholds', () => {
    const r = modeTrigger({ attestedListings: 10, activeBuyers: 5, activeSellers: 3, rfqsPerWeek: 2, quoteDispersionPct: dec('0.20'), quartersBelow: 0 })
    expect(r.recommended).toBe('rfq')
  })

  it('stays at desk one short of either rfq threshold', () => {
    expect(modeTrigger({ attestedListings: 9, activeBuyers: 5, activeSellers: 0, rfqsPerWeek: 0, quoteDispersionPct: dec('1'), quartersBelow: 0 }).recommended).toBe('desk')
    expect(modeTrigger({ attestedListings: 10, activeBuyers: 4, activeSellers: 0, rfqsPerWeek: 0, quoteDispersionPct: dec('1'), quartersBelow: 0 }).recommended).toBe('desk')
  })

  it('recommends posted once ≥20 sellers, ≥50 rfqs/week and dispersion <5%', () => {
    const r = modeTrigger({ attestedListings: 10, activeBuyers: 5, activeSellers: 20, rfqsPerWeek: 50, quoteDispersionPct: dec('0.049'), quartersBelow: 0 })
    expect(r.recommended).toBe('posted')
  })

  it('does not recommend posted at exactly 5% dispersion (strictly below)', () => {
    const r = modeTrigger({ attestedListings: 10, activeBuyers: 5, activeSellers: 20, rfqsPerWeek: 50, quoteDispersionPct: dec('0.05'), quartersBelow: 0 })
    expect(r.recommended).toBe('rfq')
  })

  it('reversalDue is true only once a full quarter has been missed', () => {
    expect(reversalDue(0)).toBe(false)
    expect(reversalDue(1)).toBe(true)
  })
})

describe('domain/rfq — twoSidedCoverage', () => {
  it('is the share of RFQs with ≥2 quotes from distinct sellers', () => {
    const rfqs = [
      { rfqId: 'r1', quotes: [{ sellerId: 's1' }, { sellerId: 's2' }] },
      { rfqId: 'r2', quotes: [{ sellerId: 's1' }] },
      { rfqId: 'r3', quotes: [{ sellerId: 's1' }, { sellerId: 's1' }] }, // same seller twice ≠ two-sided
    ]
    expect(twoSidedCoverage(rfqs).toString()).toBe(dec('1').div(3).toString())
  })

  it('is 0 for an empty input, not NaN', () => {
    expect(twoSidedCoverage([]).isZero()).toBe(true)
  })
})
