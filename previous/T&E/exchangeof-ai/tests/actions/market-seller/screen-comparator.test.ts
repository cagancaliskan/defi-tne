/* SECURITY-R2 SEC2-037: one comparator for a price screen, wherever the price is screened.

   The wizard's screen converted the latest unflagged index point into the listing's settlement
   currency; the ask update used the point only when its currency already WAS the settlement
   currency (never: series are USD), so a TRY posted offer was re-screened on the list-rate
   equivalent while its intake and the match read index bands. Now both call
   `screenComparatorOf` (lib/queries/market-seller/corridor.ts), whose pure half is pinned here,
   and both store the basis `screenBasisRecord` writes — which is what the match re-reads
   (`screenListingPrice`). A TRY-over-USD price reads one band at intake, on a new ask and at the
   match.

   Pure TypeScript: the modules import the query layer, whose client opens a pool at import. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

import { screenBasisRecord, screenFor, type CorridorBasis } from '@/lib/actions/market-seller/rules'
import { screenListingPrice } from '@/lib/actions/transfers/core/screen'
import { pickScreenComparator } from '@/lib/queries/market-seller/corridor'
import type { FxRow, SeriesPointRow } from '@/lib/queries/market-seller/reference'

/** A TRY book on a USD list rate: the corridor was converted at 40 TRY per USD. */
const BASIS: CorridorBasis = {
  kind: 'list_rate_equivalent',
  instrument_list_rate_id: '11111111-1111-4111-8111-111111111111',
  rate_basis: 'list',
  list_rate: '150',
  list_rate_currency: 'USD',
  observed_at: '2026-08-27T00:00:00.000Z',
  source: 'https://example.test/price-list',
  derived: true,
  fx: null,
  forecast_as_of: null,
  facts: {
    structure: 'prepaid',
    listRate: '6000.0000000000',
    committedRate: '4000.0000000000',
    exitCostPerUnit: null,
    useValuePerUnit: '0.0000000000',
    fees: { sellerRate: '0.08', buyerRate: '0' },
  },
  fee_schedule_code: 'assignment_posted',
  fee_provenance: 'EST',
}

const POINT: SeriesPointRow = {
  code: 'TE.azure_ptu.westeurope.D2.6-12',
  value: '100',
  currency: 'USD',
  asOf: '2026-09-12',
  publishedAt: '2026-09-13T00:00:00.000Z',
  nTx: 7,
  nPairs: 5,
}

const FX: FxRow = { id: '22222222-2222-4222-8222-222222222222', rate: '40', rateDate: '2026-09-01', source: 'test' }

const TRY_LISTING = { instrument: 'azure_ptu' as const, region: 'westeurope', dataClass: 'D2', settlementCurrency: 'TRY' }

describe('pickScreenComparator — the index point in the settlement currency, else the list-rate equivalent', () => {
  it('converts a USD point into a TRY comparator with the dated rate, and says which rate', () => {
    const p = pickScreenComparator({ ...TRY_LISTING, basis: BASIS, point: POINT, fx: FX })
    expect(p.comparator.kind).toBe('index')
    expect(String(p.comparator.value)).toBe('4000')
    expect(p.comparator.ref).toBe(POINT.code)
    expect(p.comparator.derived).toBe(false)
    expect(p).toMatchObject({ seriesCode: POINT.code, comparatorRef: null, fxRateId: FX.id })
  })

  it('a point already in the settlement currency needs no rate', () => {
    const p = pickScreenComparator({ ...TRY_LISTING, settlementCurrency: 'USD', basis: BASIS, point: POINT, fx: null })
    expect(p.comparator.kind).toBe('index')
    expect(String(p.comparator.value)).toBe('100')
    expect(p.fxRateId).toBeNull()
  })

  it('no rate to convert with, or no unflagged point: the list-rate equivalent, with its row and its mix', () => {
    for (const p of [
      pickScreenComparator({ ...TRY_LISTING, basis: BASIS, point: POINT, fx: null }),
      pickScreenComparator({ ...TRY_LISTING, basis: BASIS, point: null, fx: FX }),
    ]) {
      expect(p.comparator.kind).toBe('list_rate_equivalent')
      expect(String(p.comparator.value)).toBe('6000')
      expect(p.comparator.derived).toBe(true)
      expect(p).toMatchObject({ seriesCode: null, comparatorRef: BASIS.instrument_list_rate_id, fxRateId: null })
    }
  })
})

describe('one band for one price: the intake screen, a new ask and the match', () => {
  const pick = pickScreenComparator({ ...TRY_LISTING, basis: BASIS, point: POINT, fx: FX })
  // What the wizard (or the ask update) stores on the listing after screening its own price.
  const stored = screenBasisRecord(screenFor('3000', BASIS.facts, pick.comparator), '3000', 'TRY', pick)
  const listing = { id: 'l-1', corridor_reference_basis: JSON.stringify(BASIS), screen_comparator_kind: 'index', screen_basis: stored }

  it.each([
    ['2700', 'green'], // ≥ 0.65 × 4000
    ['2200', 'amber'], // 0.45–0.65 × 4000
    ['1700', 'red'], //  < 0.45 × 4000
  ])('TRY %s reads %s everywhere', (price, band) => {
    expect(screenFor(price, BASIS.facts, pick.comparator).band).toBe(band)
    expect(screenListingPrice(listing, price).band).toBe(band)
  })

  it('the old ask path (a USD point ignored on a TRY book) read the list comparator: an amber price passed green, another read a false red', () => {
    const listOnly = pickScreenComparator({ ...TRY_LISTING, basis: BASIS, point: null, fx: null })
    expect(screenFor('2500', BASIS.facts, listOnly.comparator).band).toBe('green')
    expect(screenFor('2500', BASIS.facts, pick.comparator).band).toBe('amber')
    expect(screenFor('2300', BASIS.facts, listOnly.comparator).band).toBe('red')
    expect(screenFor('2300', BASIS.facts, pick.comparator).band).toBe('amber')
  })
})
