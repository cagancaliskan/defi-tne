import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { basisMix, dollarHeadlineSuppressed } from '@/domain/spread'
import type { MarketReference } from '@/domain/spread'

function ref(basis: MarketReference['basis'], weight = 1): MarketReference {
  return { basis, rate: new Decimal(10), weight: new Decimal(weight) }
}

describe('basisMix', () => {
  it('every basis is present, zero on an empty set', () => {
    const mix = basisMix([])
    expect(mix.posted_rate.toString()).toBe('0')
    expect(mix.venue_print.toString()).toBe('0')
    expect(mix.desk_brokered.toString()).toBe('0')
    expect(Object.keys(mix)).toContain('modelled')
  })
  it('weights by the given weight, defaulting to 1', () => {
    const mix = basisMix([ref('posted_rate', 3), ref('desk_brokered', 1)])
    expect(mix.posted_rate.toString()).toBe('0.75')
    expect(mix.desk_brokered.toString()).toBe('0.25')
    expect(mix.venue_print.toString()).toBe('0')
  })
})

describe('dollarHeadlineSuppressed — 05 §2.6 / 16 §6.3 (posted_rate + modelled > 0.80)', () => {
  it('{posted_rate: 1.00} suppresses', () => {
    const mix = basisMix([ref('posted_rate', 100)])
    expect(mix.posted_rate.toString()).toBe('1')
    expect(dollarHeadlineSuppressed(mix)).toBe(true)
  })
  it('0.79 un-suppresses', () => {
    const mix = basisMix([ref('posted_rate', 79), ref('desk_brokered', 21)])
    expect(mix.posted_rate.toString()).toBe('0.79')
    expect(dollarHeadlineSuppressed(mix)).toBe(false)
  })
  it('exactly 0.80 does not suppress (strictly greater than 80% suppresses)', () => {
    const mix = basisMix([ref('posted_rate', 80), ref('desk_brokered', 20)])
    expect(dollarHeadlineSuppressed(mix)).toBe(false)
  })
  it('posted_rate and modelled combine toward the threshold', () => {
    const mix = basisMix([ref('posted_rate', 50), ref('modelled', 40), ref('desk_brokered', 10)])
    expect(dollarHeadlineSuppressed(mix)).toBe(true) // 0.90 > 0.80
  })
})
