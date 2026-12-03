/* lib/market-cookie.ts — the remembered instrument is input from the browser: only the shape
   this module writes, naming an instrument the board offers now, is ever accepted. */
import { describe, expect, it } from 'vitest'
import { INSTRUMENT_KIND } from '@/domain/enums'
import { MARKET_COOKIE, readMarketCookie, writeMarketCookie } from '@/lib/market-cookie'

const KNOWN = [...INSTRUMENT_KIND]

describe('readMarketCookie', () => {
  it.each([
    ['undefined', undefined],
    ['empty', ''],
    ['a bare code without the prefix', 'azure_ptu'],
    ['garbage', 'i:<script>'],
    ['upper case', 'i:AZURE_PTU'],
    ['a trailing space', 'i:azure_ptu '],
    ['a second value', 'i:azure_ptu;i:openai_gc'],
    ['a code too short for the shape', 'i:a'],
    ['a 4KB string', `i:${'a'.repeat(4096)}`],
    ['a well-shaped code that is no instrument', 'i:not_an_instrument'],
  ])('refuses %s', (_label, raw) => {
    expect(readMarketCookie(raw, KNOWN)).toBeNull()
  })

  it('refuses a real instrument the board does not offer now', () => {
    expect(readMarketCookie('i:bedrock_pt', ['azure_ptu', 'openai_gc'])).toBeNull()
  })

  it('refuses everything when the board offers nothing', () => {
    expect(readMarketCookie('i:azure_ptu', [])).toBeNull()
  })

  it.each(INSTRUMENT_KIND.map((i) => [i]))('round-trips %s', (i) => {
    expect(readMarketCookie(writeMarketCookie(i), KNOWN)).toBe(i)
  })

  it('names the cookie te-market and writes i:<code>', () => {
    expect(MARKET_COOKIE).toBe('te-market')
    expect(writeMarketCookie('openai_gc')).toBe('i:openai_gc')
  })
})
