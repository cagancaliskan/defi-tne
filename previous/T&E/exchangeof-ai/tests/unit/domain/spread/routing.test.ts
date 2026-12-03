import { describe, expect, it } from 'vitest'
import { routingSignal } from '@/domain/spread'

describe('routingSignal — 05 §2.6 / Tension 6', () => {
  it('a restructurable (volume) problem routes to the desk', () => {
    expect(routingSignal(true, false)).toBe('desk')
  })
  it('a price-moved problem routes to the venue', () => {
    expect(routingSignal(false, true)).toBe('venue')
  })
  it('neither problem routes nowhere', () => {
    expect(routingSignal(false, false)).toBe('none')
  })
  it('both problems: volume takes precedence (restructuring is checked first)', () => {
    expect(routingSignal(true, true)).toBe('desk')
  })
})
