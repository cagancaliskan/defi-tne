/* lib/env/secret.ts — a weak or published secret never signs anything (Wave 0 round 4). */
import { afterEach, describe, expect, it } from 'vitest'

import { isWeakSecret, PUBLIC_PLACEHOLDERS, requireSecret, secretEquals } from '@/lib/env/secret'

describe('isWeakSecret', () => {
  it('refuses missing, short and published values', () => {
    expect(isWeakSecret(undefined)).toBe(true)
    expect(isWeakSecret('')).toBe(true)
    expect(isWeakSecret('a'.repeat(31))).toBe(true)
    for (const p of PUBLIC_PLACEHOLDERS) expect(isWeakSecret(p)).toBe(true)
  })
  it('accepts a 32-byte hex secret', () => {
    expect(isWeakSecret('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef')).toBe(false)
  })
})

describe('requireSecret', () => {
  const saved = process.env.TEST_ONLY_SECRET
  afterEach(() => {
    if (saved === undefined) delete process.env.TEST_ONLY_SECRET
    else process.env.TEST_ONLY_SECRET = saved
  })
  it('returns a strong configured secret unchanged', () => {
    process.env.TEST_ONLY_SECRET = 'f'.repeat(64)
    expect(requireSecret('TEST_ONLY_SECRET')).toBe('f'.repeat(64))
  })
  it('never returns a placeholder: under test a weak value becomes a random per-process secret', () => {
    process.env.TEST_ONLY_SECRET = 'change-me-32-bytes-hex'
    const s = requireSecret('TEST_ONLY_SECRET')
    expect(PUBLIC_PLACEHOLDERS.has(s)).toBe(false)
    expect(s).toHaveLength(64)
    expect(requireSecret('TEST_ONLY_SECRET')).toBe(s)
  })
})

describe('secretEquals', () => {
  it('compares exactly', () => {
    expect(secretEquals('abc', 'abc')).toBe(true)
    expect(secretEquals('abd', 'abc')).toBe(false)
    expect(secretEquals('ab', 'abc')).toBe(false)
    expect(secretEquals(null, 'abc')).toBe(false)
  })
})
