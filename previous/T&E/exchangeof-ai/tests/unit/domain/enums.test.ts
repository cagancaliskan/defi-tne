import { describe, expect, it } from 'vitest'
import { ENUMS, INTEGRATION_DEPTH, MARKET_FORM, PRICE_MODE, isOneOf } from '@/domain/enums'

describe('domain/enums', () => {
  it('every enum is a non-empty set of unique snake_case codes without the bare word', () => {
    for (const [name, values] of Object.entries(ENUMS)) {
      expect(values.length, name).toBeGreaterThan(0)
      expect(new Set(values).size, name).toBe(values.length)
      for (const v of values) {
        expect(v, `${name}.${v}`).toMatch(/^[A-Za-z0-9_]+$/)
        expect(v.toLowerCase(), `${name}.${v}`).not.toMatch(/^phase$/)
      }
    }
  })
  it('the three enums that replace the bare word exist', () => {
    expect(INTEGRATION_DEPTH).toEqual(['consented', 'partner', 'native'])
    expect(PRICE_MODE).toEqual(['desk', 'rfq', 'posted'])
    expect(MARKET_FORM).toEqual(['assignment', 'standardised'])
  })
  it('isOneOf narrows', () => {
    expect(isOneOf(PRICE_MODE, 'rfq')).toBe(true)
    expect(isOneOf(PRICE_MODE, 'auction')).toBe(false)
  })
})
