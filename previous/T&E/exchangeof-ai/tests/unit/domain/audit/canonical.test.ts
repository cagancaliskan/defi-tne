/* RFC 8785 JCS canonicalization — ADR-05. docs/design/panel/integrity.md §3.14. */
import { describe, expect, it } from 'vitest'
import { canonicalJson } from '@/domain/audit'

describe('domain/audit canonicalJson', () => {
  it('sorts object keys regardless of input order', () => {
    const a = canonicalJson({ b: 1, a: 2, c: { z: 1, y: 2 } })
    const b = canonicalJson({ c: { y: 2, z: 1 }, a: 2, b: 1 })
    expect(a).toBe(b)
    expect(a).toBe('{"a":2,"b":1,"c":{"y":2,"z":1}}')
  })
  it('is whitespace-free', () => {
    expect(canonicalJson({ a: 'x', b: [1, 2] })).toBe('{"a":"x","b":[1,2]}')
  })
  it('escapes control characters and quotes in strings', () => {
    expect(canonicalJson('a"b\nc')).toBe('"a\\"b\\nc"')
  })
  it('serializes null, true, false', () => {
    expect(canonicalJson({ a: null, b: true, c: false })).toBe('{"a":null,"b":true,"c":false}')
  })
  it('preserves array order (arrays are never sorted)', () => {
    expect(canonicalJson([3, 1, 2])).toBe('[3,1,2]')
  })
  it('refuses a non-finite number', () => {
    expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow()
    expect(() => canonicalJson(Number.NaN)).toThrow()
  })
})
