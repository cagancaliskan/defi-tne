/* `listOf` — names joined the way each locale joins a list (W2 C0; BUILD-SPEC R4). */
import { describe, expect, it } from 'vitest'

import { listOf } from '@/lib/fmt/list'

describe('listOf', () => {
  it('joins with "and" in English and "ve" in Turkish, the language\'s own commas', () => {
    expect(listOf(['Ayşe Demir'], 'en')).toBe('Ayşe Demir')
    expect(listOf(['Ayşe Demir', 'Can Öz'], 'en')).toBe('Ayşe Demir and Can Öz')
    expect(listOf(['Ayşe Demir', 'Can Öz', 'Lin Chen'], 'en')).toBe('Ayşe Demir, Can Öz and Lin Chen')
    expect(listOf(['Ayşe Demir', 'Can Öz'], 'tr')).toBe('Ayşe Demir ve Can Öz')
    expect(listOf(['Ayşe Demir', 'Can Öz', 'Lin Chen'], 'tr')).toBe('Ayşe Demir, Can Öz ve Lin Chen')
  })

  it('joins with "or" / "veya" as a disjunction', () => {
    expect(listOf(['Ayşe Demir', 'Can Öz'], 'en', 'disjunction')).toBe('Ayşe Demir or Can Öz')
    expect(listOf(['Ayşe Demir', 'Can Öz'], 'tr', 'disjunction')).toBe('Ayşe Demir veya Can Öz')
  })

  it('answers the empty string for nobody — "nobody" is the caller\'s own sentence', () => {
    expect(listOf([], 'en')).toBe('')
    expect(listOf([], 'tr', 'disjunction')).toBe('')
  })

  it('keeps the order it is given', () => {
    expect(listOf(['Zed', 'Ada'], 'en')).toBe('Zed and Ada')
  })
})
