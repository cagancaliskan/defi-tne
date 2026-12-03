/* "A number without a source does not go out." integrity §4.3; ADR-19. */
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { PROVENANCE_TAG } from '@/domain/enums'
import { FACTS, fact, founderInputs } from '@/content/facts'

describe('content/facts', () => {
  it('every fact carries a non-empty source and a valid provenance tag', () => {
    for (const f of FACTS) {
      expect(f.source, `${f.key} has no source`).toMatch(/\S/)
      expect(PROVENANCE_TAG, `${f.key} tag ${f.tag}`).toContain(f.tag)
      expect(f.unit, `${f.key} has no unit`).toMatch(/\S/)
    }
  })
  it('keys are unique and dotted', () => {
    const keys = FACTS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^[a-z0-9_]+(\.[A-Za-z0-9_]+)+$/)
  })
  it('values are decimal strings, never numbers', () => {
    for (const f of FACTS) {
      expect(typeof f.value).toBe('string')
      expect(() => new Decimal(f.value)).not.toThrow()
      expect(new Decimal(f.value).isNaN()).toBe(false)
    }
  })
  it('the three open founder inputs are marked', () => {
    const keys = founderInputs().map((f) => f.key)
    expect(keys).toContain('fee.face_value.buyer_rate')
    expect(keys).toContain('fee.waiver.launch_first_three')
    for (const f of founderInputs()) expect(f.tag).toBe('EST')
  })
  it('lookup throws on a missing key', () => {
    expect(fact('index.threshold.n_tx').value).toBe('5')
    expect(() => fact('no.such.key' as never)).toThrow(/no fact/)
  })
})
