/* `listing.corridor_reference_basis` is a text column holding JSON, and four pages read it.

   They read it with `JSON.parse(raw) as CorridorBasis` and no guard, so a row whose value was
   not an object threw during the server render — HTTP 200 with a broken page, the failure
   mode a status-code crawl cannot see. Twenty seeded rows were exactly that: three seeds
   wrote the bare comparator kind `list_rate_equivalent` into the basis column, one place left
   of the `screen_comparator_kind` the same literal correctly fills.

   The seeds are fixed. These tests are about the READER, because a cast is not a parse and
   the next bad row must degrade to "this listing has no basis" — a state every caller has
   always handled — rather than take the page down. */
import { describe, expect, it } from 'vitest'

import { corridorBasisOf } from '@/lib/actions/market-seller/rules'

const VALID = JSON.stringify({
  kind: 'list_rate_equivalent',
  instrument_list_rate_id: 'cc66f32d-0448-5886-bc67-59472a509141',
  rate_basis: 'derived',
  list_rate: '150.0000000000',
  list_rate_currency: 'USD',
  observed_at: '2026-08-27T21:00:00.000Z',
  source: '[EST] fixture',
  derived: true,
  fx: null,
  forecast_as_of: null,
  facts: { structure: 'prepaid', listRate: '150.0000000000', committedRate: '138.0000000000', exitCostPerUnit: null, useValuePerUnit: '0.0000000000', fees: { sellerRate: '0.1000', buyerRate: '0' } },
  fee_schedule_code: 'assignment_desk',
  fee_provenance: 'EST',
})

describe('corridorBasisOf', () => {
  it('reads a stored basis', () => {
    const basis = corridorBasisOf(VALID)
    expect(basis?.kind).toBe('list_rate_equivalent')
    expect(basis?.list_rate).toBe('150.0000000000')
  })

  it('returns null for the bare comparator kind that twenty seeded rows carried', () => {
    expect(corridorBasisOf('list_rate_equivalent')).toBeNull()
  })

  it('returns null rather than throwing on anything that is not a basis object', () => {
    for (const raw of ['', 'null', 'undefined', '[]', '"a string"', '42', '{', '{"kind":"index"}', '{"no":"kind"}']) {
      expect(() => corridorBasisOf(raw), raw).not.toThrow()
      expect(corridorBasisOf(raw), raw).toBeNull()
    }
  })

  it('treats an absent column as an absent basis', () => {
    expect(corridorBasisOf(null)).toBeNull()
  })
})
