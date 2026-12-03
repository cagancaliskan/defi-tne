/* Turkish tax identifiers by their own arithmetic (domain/identity/tr-id.ts; W2-L7, D10). A number
   that fails its check digits is refused at the field, before the vendor, the duplicate flag
   (0908) or a stored row sees it. */
import { describe, expect, it } from 'vitest'

import { canonicalTaxId, isValidTaxId, isValidTckn, isValidVkn, isValidYkn, maskTaxId } from '@/domain/identity/tr-id'

describe('TCKN — eleven digits, two check digits, never a leading zero', () => {
  it('accepts a well-formed number', () => {
    expect(isValidTckn('10000000146')).toBe(true)
  })
  it('refuses a wrong tenth or eleventh digit', () => {
    expect(isValidTckn('10000000156')).toBe(false)
    expect(isValidTckn('10000000147')).toBe(false)
  })
  it('refuses a leading zero, a wrong length and letters', () => {
    expect(isValidTckn('00000000146')).toBe(false)
    expect(isValidTckn('1000000014')).toBe(false)
    expect(isValidTckn('100000001466')).toBe(false)
    expect(isValidTckn('1000000014a')).toBe(false)
  })
  it('a foreign resident\'s YKN is the same rule, starting with 9', () => {
    // 9 · 00000000 · check digits by the TCKN rule.
    const d = [9, 0, 0, 0, 0, 0, 0, 0, 0]
    const tenth = ((((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10) + 10) % 10
    const eleventh = [...d, tenth].reduce((a, b) => a + b, 0) % 10
    const ykn = [...d, tenth, eleventh].join('')
    expect(isValidYkn(ykn)).toBe(true)
    expect(isValidYkn('10000000146')).toBe(false)
  })
})

describe('VKN — ten digits, one check digit', () => {
  it('accepts well-formed numbers, the zero-led one included', () => {
    for (const v of ['1234567890', '0000000001', '9876543217', '4770012346']) expect(isValidVkn(v), v).toBe(true)
  })
  it('refuses a wrong check digit and a wrong length', () => {
    expect(isValidVkn('1234567891')).toBe(false)
    expect(isValidVkn('123456789')).toBe(false)
    expect(isValidVkn('12345678901')).toBe(false)
  })
})

describe('by scheme', () => {
  it('checks the Turkish schemes by their digits and the others by their shape', () => {
    expect(isValidTaxId('tr_tckn', '10000000146')).toBe(true)
    expect(isValidTaxId('tr_tckn', '10000000147')).toBe(false)
    expect(isValidTaxId('tr_vkn', '1234567890')).toBe(true)
    expect(isValidTaxId('eu_vat', 'DE 123456789')).toBe(true)
    expect(isValidTaxId('national_tax_id', 'x')).toBe(false)
    expect(isValidTaxId('national_tax_id', 'AB\ncd')).toBe(false)
  })
  it('stores one value however the number was typed, and shows only the last four', () => {
    expect(canonicalTaxId('de 123-456 789')).toBe('DE123456789')
    expect(maskTaxId('10000000146')).toBe('•••••••0146')
    expect(maskTaxId('123')).toBe('123')
  })
})
