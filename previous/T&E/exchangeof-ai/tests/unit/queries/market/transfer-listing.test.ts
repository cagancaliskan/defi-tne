/* listingPanels — the seller's listing panels on the transfer sheet (v4.3, 23 Sep 2026).

   The conditions are the retired listing record's (/market/listings/[id]), moved out of a
   JSX ternary into lib/queries/market/transfer-listing.ts so they are pinned here:

     · the corridor PREVIEW when a readable basis was computed and the stored status is open;
     · the corridor REF (<CorridorEmpty>) in place of the refusal for a `corridor_empty` rejection;
     · the stored SCREEN BASIS, printed, for a `stolen_inventory_red` rejection only;
     · nothing drawn from a basis that does not parse, or from a corridor never computed.

   Who may see these at all is not decided here: the input is the seller's own listing row,
   read under the seller's session (RLS) — tests/db/market-sheets.test.ts proves the seat. */
import { describe, expect, it } from 'vitest'

import { listingPanels, type ListingPanelsInput } from '@/lib/queries/market/transfer-listing'

const COMPUTED_AT = '2026-09-11T07:00:00.000Z'

/** The shape `listing.corridor_reference_basis` stores (db/seed/market-seller.ts writes it). */
const BASIS = {
  kind: 'list_rate_equivalent',
  instrument_list_rate_id: '0b0c0d0e-1111-4222-8333-444455556666',
  rate_basis: 'derived',
  list_rate: '150.0000000000',
  list_rate_currency: 'USD',
  observed_at: '2026-08-27T21:00:00.000Z',
  source: '[EST] seeded comparator',
  derived: true,
  fx: { id: '0b0c0d0e-7777-4888-9999-aaaabbbbcccc', rate: '41.2500000000', rate_date: '2026-09-10' },
  forecast_as_of: null,
  facts: { structure: 'prepaid', listRate: '6187.5000000000', committedRate: '4125.0000000000', exitCostPerUnit: null, useValuePerUnit: '0.0000000000', fees: {} },
  fee_schedule_code: 'assignment_desk',
  fee_provenance: 'EST',
}

const SCREEN = { comparatorKind: 'list_rate_equivalent', band: 'red', screenedPrice: '40.0000000000', reasonCode: 'stolen_inventory_red' }

function listing(over: Partial<ListingPanelsInput> = {}): ListingPanelsInput {
  return {
    state: 'listed',
    exitReason: null,
    corridorStatus: 'open',
    corridorReferenceBasis: JSON.stringify(BASIS),
    corridorComputedAt: COMPUTED_AT,
    screenBasis: null,
    ...over,
  }
}

describe('the corridor preview', () => {
  it('an open corridor with a readable basis → the preview, on the basis and stamp it was computed on', () => {
    const p = listingPanels(listing())
    expect(p.corridor).toEqual({ status: 'open', basis: BASIS, computedAt: COMPUTED_AT })
    expect(p.screenBasis).toBeNull()
  })

  it('a TRY listing before `listed` (Anadolu Enerji at kyb_cleared) still shows the corridor it was computed with', () => {
    const p = listingPanels(listing({ state: 'kyb_cleared' }))
    expect(p.corridor?.status).toBe('open')
    // The FX reference travels in the basis: <CorridorPreview> draws the USD reference from it.
    expect(p.corridor?.basis.fx?.rate).toBe('41.2500000000')
  })

  it('an open corridor on a listing that has left the market (withdrawn) is still the corridor at listing', () => {
    expect(listingPanels(listing({ state: 'withdrawn', exitReason: 'withdrawn' })).corridor?.status).toBe('open')
  })

  it('a stored status that is not open, outside a corridor_empty rejection → nothing', () => {
    expect(listingPanels(listing({ corridorStatus: 'empty' })).corridor).toBeNull()
    expect(listingPanels(listing({ corridorStatus: null })).corridor).toBeNull()
  })

  it('a corridor never computed (intake: no stamp, no basis) → nothing', () => {
    expect(listingPanels(listing({ state: 'intake', corridorComputedAt: null })).corridor).toBeNull()
    expect(listingPanels(listing({ state: 'intake', corridorReferenceBasis: null, corridorComputedAt: null })).corridor).toBeNull()
  })

  it('a basis that does not parse is a basis the sheet does not have — never a guessed panel', () => {
    // The bare comparator kind is what twenty seeded rows once held where the object belongs.
    for (const raw of ['list_rate_equivalent', '"list_rate_equivalent"', '{not json', 'null', JSON.stringify({ ...BASIS, kind: 'index' })]) {
      expect(listingPanels(listing({ corridorReferenceBasis: raw })).corridor, raw).toBeNull()
    }
  })
})

describe('the corridor REF for an empty corridor', () => {
  it('a corridor_empty rejection with its basis → the REF, which carries its own refusal', () => {
    const p = listingPanels(listing({ state: 'rejected', exitReason: 'corridor_empty', corridorStatus: 'empty' }))
    expect(p.corridor).toEqual({ status: 'empty', basis: BASIS, computedAt: COMPUTED_AT })
    expect(p.screenBasis).toBeNull()
  })

  it('a corridor_empty rejection whose basis cannot be read → no REF; the sheet falls back to the bare refusal', () => {
    expect(listingPanels(listing({ state: 'rejected', exitReason: 'corridor_empty', corridorStatus: 'empty', corridorReferenceBasis: null })).corridor).toBeNull()
  })

  it('an exit reason on a listing that is not rejected is not a rejection', () => {
    expect(listingPanels(listing({ state: 'withdrawn', exitReason: 'corridor_empty', corridorStatus: 'empty' })).corridor).toBeNull()
  })
})

describe('the stored screen basis', () => {
  it('a red rejection with a stored basis → printed exactly as the record printed it', () => {
    const p = listingPanels(listing({ state: 'rejected', exitReason: 'stolen_inventory_red', screenBasis: SCREEN }))
    expect(p.screenBasis).toBe(JSON.stringify(SCREEN, null, 2))
    expect(p.screenBasis).toContain('list_rate_equivalent')
  })

  it('a red rejection keeps the corridor preview beside it, as the record did', () => {
    const p = listingPanels(listing({ state: 'rejected', exitReason: 'stolen_inventory_red', screenBasis: SCREEN }))
    expect(p.corridor?.status).toBe('open')
  })

  it('a red rejection with nothing stored → nothing printed', () => {
    expect(listingPanels(listing({ state: 'rejected', exitReason: 'stolen_inventory_red', screenBasis: null })).screenBasis).toBeNull()
  })

  it('a stored basis is never printed outside a red rejection', () => {
    expect(listingPanels(listing({ screenBasis: SCREEN })).screenBasis, 'listed, green').toBeNull()
    expect(listingPanels(listing({ state: 'rejected', exitReason: 'under_120_days', screenBasis: SCREEN })).screenBasis, 'another refusal').toBeNull()
    expect(listingPanels(listing({ state: 'withdrawn', exitReason: 'stolen_inventory_red', screenBasis: SCREEN })).screenBasis, 'not rejected').toBeNull()
  })
})
