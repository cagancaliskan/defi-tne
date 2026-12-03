/* A reference rate is a LEVEL, never a change (walk loop 3: the proof pack said "+$100.00/PTU-mo").
   Only a delta carries a "+". */
import { describe, expect, it } from 'vitest'

import { referenceObservation } from '@/lib/index/observations'

const r = { rate: '100', unit: 'PTU-month', currency: 'USD', nInputs: 1, observedAt: '2026-10-10T10:01:00.000Z' }

describe('referenceObservation', () => {
  it('a printed or brokered rate is unsigned', () => {
    for (const basis of ['venue_print', 'desk_brokered'] as const) expect(referenceObservation({ ...r, basis }).signed, basis).toBeFalsy()
  })

  it('no other basis is signed either', () => {
    for (const basis of ['venue_quote', 'posted_rate', 'modelled'] as const) expect(referenceObservation({ ...r, basis }).signed, basis).toBeFalsy()
  })
})
