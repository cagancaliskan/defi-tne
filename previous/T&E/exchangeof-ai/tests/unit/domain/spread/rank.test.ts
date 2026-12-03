import { describe, expect, it } from 'vitest'
import { REFERENCE_RANK, rankOf } from '@/domain/spread'
import { REFERENCE_BASIS } from '@/domain/enums'

describe('REFERENCE_RANK — 04 §8.2 hierarchy, pinned order', () => {
  it('is exactly the order the brief specifies', () => {
    expect(REFERENCE_RANK).toEqual([
      'venue_print',
      'desk_brokered',
      'panel_contributed',
      'observed_bilateral',
      'venue_quote',
      'posted_rate',
      'modelled',
    ])
  })
  it('desk_brokered ranks immediately after venue_print — full weight, not a lesser proxy (04 §8.2)', () => {
    expect(rankOf('desk_brokered')).toBe(rankOf('venue_print') + 1)
  })
  it('posted_rate and modelled sit at the bottom, in that order', () => {
    expect(rankOf('posted_rate')).toBeLessThan(rankOf('modelled'))
    expect(rankOf('modelled')).toBe(REFERENCE_RANK.length - 1)
  })
  it('covers every ReferenceBasis enum member exactly once', () => {
    expect(new Set(REFERENCE_RANK).size).toBe(REFERENCE_RANK.length)
    expect([...REFERENCE_RANK].sort()).toEqual([...REFERENCE_BASIS].sort())
  })
  it('throws on an unranked value', () => {
    // @ts-expect-error deliberately invalid basis
    expect(() => rankOf('not_a_basis')).toThrow(/unranked/)
  })
})
