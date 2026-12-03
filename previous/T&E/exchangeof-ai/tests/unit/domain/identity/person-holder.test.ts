/* A payout account in a person's own name (domain/identity/person-holder.ts; W2-L7, D10): the
   person fold, and no joint holder. */
import { describe, expect, it } from 'vitest'

import { isJointHolder, personHolderMatches } from '@/domain/identity/person-holder'

describe('the person fold', () => {
  it('one person typed three ways is one holder', () => {
    for (const h of ['Deniz Kaya', 'DENİZ KAYA', 'Deniz  Kaya', 'deniz kaya']) expect(personHolderMatches(h, 'Deniz Kaya'), h).toBe(true)
    expect(personHolderMatches('İsmail Yılmaz', 'ISMAIL YILMAZ')).toBe(true)
  })
  it('another person is not the holder, and nothing is dropped from a person\'s name', () => {
    expect(personHolderMatches('Deniz Kaya Ltd', 'Deniz Kaya')).toBe(false)
    expect(personHolderMatches('Ali Kaya', 'Deniz Kaya')).toBe(false)
    expect(personHolderMatches('', 'Deniz Kaya')).toBe(false)
  })
})

describe('a joint account is not an account in the person\'s own name', () => {
  it('two names, however joined, are refused', () => {
    for (const h of ['Deniz Kaya & Ali Kaya', 'Deniz Kaya&Ali Kaya', 'Deniz Kaya ve Ali Kaya', 'Deniz Kaya and Ali Kaya', 'Kaya, Deniz; Kaya, Ali', 'Deniz Kaya + Ali Kaya', 'Deniz Kaya / Ali Kaya']) {
      expect(isJointHolder(h), h).toBe(true)
      expect(personHolderMatches(h, 'Deniz Kaya'), h).toBe(false)
    }
  })
  it('a name that merely contains the letters is not joint', () => {
    expect(isJointHolder('Vera Anderson')).toBe(false)
    expect(isJointHolder('Sevgi Veli')).toBe(false)
  })
})
