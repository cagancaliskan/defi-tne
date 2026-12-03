/* A document's kind reads as words and never takes a page down (Round 3 · Drinking water,
   transfer walk S2): the buyer's finished transfer crashed on
   `MISSING_MESSAGE: market-common.documentKind.buyer_order`. `documentKindLabel` (lib/ui/labels.ts)
   reads the gloss when there is one and the kind's own words when there is not. */
import { describe, expect, it } from 'vitest'

import { codeWords, documentKindLabel } from '@/lib/ui/labels'
import enMarket from '@/messages/en/market-common.json'
import trMarket from '@/messages/tr/market-common.json'

/** A root translator over one locale's market-common.json, shaped like next-intl's: the call
 *  THROWS on a missing key, as the app's does (MISSING_MESSAGE), so a fallback that still
 *  called it would fail here. */
function translator(market: Record<string, unknown>) {
  const get = (key: string) => key.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), { 'market-common': market })
  const t = (key: string) => {
    const v = get(key)
    if (typeof v !== 'string') throw new Error(`MISSING_MESSAGE: Could not resolve '${key}'`)
    return v
  }
  t.has = (key: string) => typeof get(key) === 'string'
  return t
}

describe('documentKindLabel', () => {
  it("the buyer's order and the broker statement have their names, in both locales", () => {
    expect(documentKindLabel(translator(enMarket), 'buyer_order')).toBe("Buyer's order")
    expect(documentKindLabel(translator(trMarket), 'buyer_order')).toBe('Alıcı siparişi')
    expect(documentKindLabel(translator(enMarket), 'broker_statement')).toBe('Broker statement')
    expect(documentKindLabel(translator(trMarket), 'broker_statement')).toBe('Aracılık beyanı')
  })

  it('a known kind still reads its gloss', () => {
    expect(documentKindLabel(translator(enMarket), 'seller_slice_schedule')).toBe('Transfer terms (seller)')
  })

  it('an unknown kind reads as its words, never a throw and never the raw code', () => {
    const t = translator(enMarket)
    expect(() => documentKindLabel(t, 'desk_recovery_evidence')).not.toThrow()
    expect(documentKindLabel(t, 'desk_recovery_evidence')).toBe('desk recovery evidence')
    expect(documentKindLabel(t, 'carve_out_signature')).toBe('carve out signature')
    expect(documentKindLabel(undefined, 'order_form')).toBe('order form')
  })

  it('EN and TR gloss the same kinds', () => {
    expect(Object.keys(trMarket.documentKind).sort()).toEqual(Object.keys(enMarket.documentKind).sort())
  })
})

describe('codeWords', () => {
  it('underscores and hyphens become single spaces', () => {
    expect(codeWords('buyer_order')).toBe('buyer order')
    expect(codeWords('a__b-c')).toBe('a b c')
    expect(codeWords('_edge_')).toBe('edge')
    expect(codeWords('plain')).toBe('plain')
  })
})
