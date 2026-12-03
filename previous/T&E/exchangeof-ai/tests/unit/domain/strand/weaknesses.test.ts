import { describe, expect, it } from 'vitest'
import { WEAKNESSES } from '@/domain/strand'

describe('WEAKNESSES — the eight known weaknesses printed with every forecast (16 §6.2)', () => {
  it('has exactly eight entries, numbered 1..8, each with a title and text', () => {
    expect(WEAKNESSES).toHaveLength(8)
    WEAKNESSES.forEach((w, i) => {
      expect(w.n).toBe(i + 1)
      expect(w.title.length).toBeGreaterThan(0)
      expect(w.text.length).toBeGreaterThan(0)
    })
  })
  it('names the L=5 constant and the unbacktested admission, verbatim as required topics', () => {
    expect(WEAKNESSES.some((w) => /L\s*=\s*5/.test(w.title))).toBe(true)
    expect(WEAKNESSES.some((w) => /unbacktested/i.test(w.title))).toBe(true)
  })
})
